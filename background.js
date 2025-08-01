// Background script for Reading Browser Extension
class TTSManager {
  constructor() {
    this.isReading = false;
    this.currentUtterance = null;
    this.defaultSettings = {
      voice: 'Google UK English Female',
      rate: 1.0,
      pitch: 1.0,
      volume: 1.0,
      elevenLabsApiKey: '',
      openaiApiKey: '',
      googleCloudApiKey: '',
      azureApiKey: '',
      azureRegion: 'eastus'
    };
    this.init();
  }

  async init() {
    // Load user settings
    this.settings = await this.loadSettings();
    
    // Listen for messages from content scripts
    chrome.runtime.onMessage.addListener(this.handleMessage.bind(this));
    
    // Listen for keyboard commands
    chrome.commands.onCommand.addListener(this.handleCommand.bind(this));
    
    console.log('TTS Manager initialized');
    console.log('Message listener attached successfully');
  }

  async loadSettings() {
    try {
      // Load main TTS settings
      const ttsResult = await chrome.storage.sync.get(['ttsSettings']);
      
      // Load API keys separately (they might be stored separately)
      const apiResult = await chrome.storage.sync.get([
        'elevenLabsApiKey', 'openaiApiKey', 'googleCloudApiKey', 
        'azureApiKey', 'azureRegion'
      ]);
      
      // Merge all settings
      const allSettings = {
        ...this.defaultSettings,
        ...ttsResult.ttsSettings,
        ...apiResult
      };
      
      console.log('Background loadSettings - API keys found:', {
        elevenLabs: !!apiResult.elevenLabsApiKey,
        openai: !!apiResult.openaiApiKey,
        googleCloud: !!apiResult.googleCloudApiKey,
        azure: !!apiResult.azureApiKey
      });
      
      // Update the instance settings
      this.settings = allSettings;
      
      return allSettings;
    } catch (error) {
      console.error('Error loading settings:', error);
      return this.defaultSettings;
    }
  }

  async saveSettings(settings) {
    try {
      await chrome.storage.sync.set({ ttsSettings: settings });
      this.settings = settings;
      console.log('Background saved settings with API keys:', {
        elevenLabs: !!settings.elevenLabsApiKey,
        openai: !!settings.openaiApiKey,
        googleCloud: !!settings.googleCloudApiKey,
        azure: !!settings.azureApiKey
      });
    } catch (error) {
      console.error('Error saving settings:', error);
    }
  }

  handleMessage(message, sender, sendResponse) {
    console.log('Background handleMessage called with:', {
      action: message.action,
      sender: sender.tab ? `tab ${sender.tab.id}` : 'extension',
      timestamp: new Date().toISOString()
    });
    
    switch (message.action) {
      case 'readText':
        this.readText(message.text, sender.tab.id);
        break;
      case 'stopReading':
        this.stopReading(sender.tab.id);
        break;
      case 'getSettings':
        sendResponse(this.settings);
        break;
      case 'updateSettings':
        // Respond immediately to prevent port closure
        sendResponse({ success: true });
        // Save settings asynchronously (don't wait for it)
        this.saveSettings(message.settings).then(() => {
          console.log('Background settings updated successfully');
          console.log('New settings API keys:', {
            elevenLabs: !!this.settings.elevenLabsApiKey,
            openai: !!this.settings.openaiApiKey
          });
        }).catch(error => {
          console.error('Background settings save failed:', error);
        });
        break;
      case 'getVoices':
        console.log('🎤 BACKGROUND: getVoices case executed!');
        // Always reload settings first to ensure we have latest API keys
        console.log('getVoices called - reloading settings...');
        this.loadSettings().then(() => {
          console.log('Settings reloaded, current API keys:', {
            elevenLabs: !!this.settings.elevenLabsApiKey,
            openai: !!this.settings.openaiApiKey,
            googleCloud: !!this.settings.googleCloudApiKey,
            azure: !!this.settings.azureApiKey
          });
          console.log('About to call getAvailableVoices...');
          return this.getAvailableVoices();
        }).then(voices => {
          console.log('🎤 BACKGROUND: Returning voices to popup:', voices.length, 'total');
          console.log('🎤 BACKGROUND: Cloud voices included:', voices.filter(v => v.provider !== 'chrome').length);
          console.log('🎤 BACKGROUND: Voice breakdown:', voices.map(v => `${v.voiceName} (${v.provider || 'chrome'})`));
          sendResponse(voices);
        }).catch(error => {
          console.error('🎤 BACKGROUND: Error getting voices:', error);
          sendResponse([]);
        });
        return true; // Keep message channel open for async response
      case 'testVoice':
        this.testVoice(message.voiceName, message.text, message.settings).then(result => sendResponse(result));
        return true; // Keep message channel open for async response
      default:
        console.log('Unknown message action:', message.action);
        break;
    }
  }

  handleCommand(command) {
    switch (command) {
      case 'read_selection':
        this.handleReadSelectionCommand();
        break;
      case 'stop_reading':
        this.stopReading();
        break;
    }
  }

  async handleReadSelectionCommand() {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (tab) {
        chrome.tabs.sendMessage(tab.id, { action: 'triggerReadSelection' });
      }
    } catch (error) {
      console.error('Error handling read selection command:', error);
    }
  }

  async readText(text, tabId) {
    if (this.isReading) {
      this.stopReading(tabId);
    }

    try {
      // Clean the text
      const cleanText = this.cleanText(text);
      
      if (!cleanText.trim()) {
        this.sendToTab(tabId, { action: 'readingError', error: 'No text to read' });
        return;
      }

      // Try Chrome TTS API first
      if (chrome.tts) {
        await this.readWithChromeTTS(cleanText, tabId);
      } else {
        // Fallback to Web Speech API via content script
        await this.readWithWebSpeechAPI(cleanText, tabId);
      }
    } catch (error) {
      console.error('Error reading text:', error);
      this.sendToTab(tabId, { action: 'readingError', error: error.message });
    }
  }

  async readWithChromeTTS(text, tabId) {
    const selectedVoice = await this.getSelectedVoiceInfo();
    
    // Route to appropriate TTS provider based on voice selection
    switch (selectedVoice.provider) {
      case 'system':
        return this.readWithSystemVoice(text, tabId, selectedVoice);
      case 'elevenlabs':
        return this.readWithElevenLabs(text, tabId, selectedVoice);
      case 'openai':
        return this.readWithOpenAI(text, tabId, selectedVoice);
      case 'google-cloud':
        return this.readWithGoogleCloud(text, tabId, selectedVoice);
      case 'azure':
        return this.readWithAzure(text, tabId, selectedVoice);
      default:
        return this.readWithChromeNative(text, tabId, selectedVoice);
    }
  }

  async readWithSystemVoice(text, tabId, voiceInfo) {
    try {
      console.log('Reading with system voice:', voiceInfo.voiceId || voiceInfo.voiceName);
      // Send to content script to use Web Speech API with specific voice
      this.sendToTab(tabId, { 
        action: 'readWithWebSpeech', 
        text: text,
        settings: {
          ...this.settings,
          voice: voiceInfo.voiceId || voiceInfo.voiceName.replace(' (System)', '')
        }
      });
    } catch (error) {
      this.sendToTab(tabId, { action: 'readingError', error: error.message });
    }
  }

  async getSelectedVoiceInfo() {
    const allVoices = await this.getAvailableVoices();
    
    // First try to find the exact voice name
    let selectedVoice = allVoices.find(voice => voice.voiceName === this.settings.voice);
    
    // If not found and the setting is for UK English Female, try to find a suitable fallback
    if (!selectedVoice && this.settings.voice === 'Google UK English Female') {
      selectedVoice = this.findBestUKEnglishFemaleVoice(allVoices);
    }
    
    return selectedVoice || { provider: 'chrome', voiceName: this.settings.voice };
  }

  findBestUKEnglishFemaleVoice(voices) {
    // Try various common names for UK English Female voices
    const ukFemalePatterns = [
      'Google UK English Female',
      'Google English (United Kingdom) Female',
      'English (United Kingdom) Female',
      'Google English (UK) Female',
      'UK English Female',
      'Google British English Female',
      'British English Female'
    ];
    
    // Look for exact matches first
    for (const pattern of ukFemalePatterns) {
      const voice = voices.find(v => v.voiceName === pattern);
      if (voice) return voice;
    }
    
    // Look for voices that contain UK/GB and Female
    const ukFemaleVoice = voices.find(v => 
      v.voiceName && 
      (v.voiceName.toLowerCase().includes('uk') || v.voiceName.toLowerCase().includes('gb') || v.voiceName.toLowerCase().includes('british')) &&
      v.voiceName.toLowerCase().includes('female')
    );
    if (ukFemaleVoice) return ukFemaleVoice;
    
    // Look for en-GB language voices that are female
    const gbVoice = voices.find(v => 
      v.lang && v.lang.toLowerCase().startsWith('en-gb') &&
      (v.voiceName.toLowerCase().includes('female') || 
       v.voiceName.toLowerCase().includes('woman') ||
       v.gender === 'female')
    );
    if (gbVoice) return gbVoice;
    
    // Last resort: any Google voice with Female in the name
    const anyFemaleVoice = voices.find(v => 
      v.voiceName && 
      v.voiceName.toLowerCase().includes('google') &&
      v.voiceName.toLowerCase().includes('female')
    );
    if (anyFemaleVoice) return anyFemaleVoice;
    
    // Return null if no suitable voice found
    return null;
  }

  async readWithChromeNative(text, tabId, voiceInfo) {
    return new Promise((resolve, reject) => {
      const utteranceOptions = {
        voiceName: this.settings.voice,
        rate: this.settings.rate,
        pitch: this.settings.pitch,
        volume: this.settings.volume,
        onEvent: (event) => {
          switch (event.type) {
            case 'start':
              this.isReading = true;
              this.sendToTab(tabId, { action: 'readingStarted' });
              break;
            case 'end':
            case 'cancelled':
            case 'interrupted':
              this.isReading = false;
              this.sendToTab(tabId, { action: 'readingStopped' });
              resolve();
              break;
            case 'error':
              this.isReading = false;
              this.sendToTab(tabId, { action: 'readingError', error: event.errorMessage || 'TTS Error' });
              reject(new Error(event.errorMessage || 'TTS Error'));
              break;
          }
        }
      };

      chrome.tts.speak(text, utteranceOptions);
    });
  }

  async readWithElevenLabs(text, tabId, voiceInfo) {
    try {
      const response = await this.callElevenLabsAPI(text, voiceInfo.voiceId);
      if (response.audioUrl) {
        await this.playAudioFromURL(response.audioUrl, tabId);
      } else if (response.audioData) {
        await this.playAudioFromData(response.audioData, response.mimeType, tabId);
      }
    } catch (error) {
      this.sendToTab(tabId, { action: 'readingError', error: error.message });
    }
  }

  async readWithOpenAI(text, tabId, voiceInfo) {
    try {
      const response = await this.callOpenAIAPI(text, voiceInfo.voiceId);
      if (response.audioUrl) {
        await this.playAudioFromURL(response.audioUrl, tabId);
      } else if (response.audioData) {
        await this.playAudioFromData(response.audioData, response.mimeType, tabId);
      }
    } catch (error) {
      this.sendToTab(tabId, { action: 'readingError', error: error.message });
    }
  }

  async readWithGoogleCloud(text, tabId, voiceInfo) {
    try {
      const response = await this.callGoogleCloudAPI(text, voiceInfo.voiceId);
      if (response.audioUrl) {
        await this.playAudioFromURL(response.audioUrl, tabId);
      } else if (response.audioData) {
        await this.playAudioFromData(response.audioData, response.mimeType, tabId);
      }
    } catch (error) {
      this.sendToTab(tabId, { action: 'readingError', error: error.message });
    }
  }

  async readWithAzure(text, tabId, voiceInfo) {
    try {
      const response = await this.callAzureAPI(text, voiceInfo.voiceId);
      if (response.audioUrl) {
        await this.playAudioFromURL(response.audioUrl, tabId);
      } else if (response.audioData) {
        await this.playAudioFromData(response.audioData, response.mimeType, tabId);
      }
    } catch (error) {
      this.sendToTab(tabId, { action: 'readingError', error: error.message });
    }
  }

  async readWithWebSpeechAPI(text, tabId) {
    // Send to content script to use Web Speech API
    this.sendToTab(tabId, { 
      action: 'readWithWebSpeech', 
      text: text,
      settings: this.settings
    });
  }

  stopReading(tabId = null) {
    if (this.isReading) {
      this.isReading = false;
      
      // Stop Chrome TTS
      if (chrome.tts) {
        chrome.tts.stop();
      }
      
      // Notify content script
      if (tabId) {
        this.sendToTab(tabId, { action: 'readingStopped' });
      } else {
        // Broadcast to all tabs
        this.broadcastToAllTabs({ action: 'stopWebSpeech' });
      }
    }
  }

  cleanText(text) {
    return text
      .replace(/\s+/g, ' ') // Replace multiple whitespace with single space
      .replace(/[^\w\s.,!?;:()\-'"]/g, '') // Remove special characters but keep punctuation
      .trim();
  }

  async getAvailableVoices() {
    console.log('getAvailableVoices called');
    const allVoices = [];
    
    // Get Chrome TTS voices (Google voices only)
    const chromeVoices = await this.getChromeVoices();
    console.log('Chrome voices loaded:', chromeVoices.length);
    allVoices.push(...chromeVoices.map(voice => ({
      ...voice,
      provider: 'chrome',
      category: this.categorizeVoice(voice.voiceName)
    })));

    console.log('Total voices:', allVoices.length);
    return allVoices;
  }

  async getChromeVoices() {
    return new Promise((resolve) => {
      if (chrome.tts) {
        chrome.tts.getVoices((voices) => {
          // Filter for high-quality voices similar to Sesame AI
          const qualityVoices = voices.filter(voice => 
            voice.lang && voice.lang.startsWith('en') && 
            (voice.voiceName.includes('Neural') || 
             voice.voiceName.includes('Premium') ||
             voice.voiceName.includes('Google') ||
             voice.remote === false) // Local voices are often higher quality
          );
          
          resolve(qualityVoices.length > 0 ? qualityVoices : voices);
        });
      } else {
        resolve([]);
      }
    });
  }

  async getCloudVoices() {
    const cloudVoices = [];
    
    console.log('Background settings API keys:', {
      elevenLabs: !!this.settings.elevenLabsApiKey,
      openai: !!this.settings.openaiApiKey,
      googleCloud: !!this.settings.googleCloudApiKey,
      azure: !!this.settings.azureApiKey
    });
    
    // ElevenLabs voices (very realistic)
    if (this.settings.elevenLabsApiKey) {
      console.log('Adding ElevenLabs voices');
      cloudVoices.push(...this.getElevenLabsVoices());
    } else {
      console.log('No ElevenLabs API key found');
    }
    
    // OpenAI TTS voices
    if (this.settings.openaiApiKey) {
      cloudVoices.push(...this.getOpenAIVoices());
    }
    
    // Google Cloud TTS voices
    if (this.settings.googleCloudApiKey) {
      cloudVoices.push(...this.getGoogleCloudVoices());
    }
    
    // Azure Speech Services
    if (this.settings.azureApiKey) {
      cloudVoices.push(...this.getAzureVoices());
    }
    
    console.log('Total cloud voices:', cloudVoices.length);
    return cloudVoices;
  }

  getElevenLabsVoices() {
    // Note: These are example voice IDs. Users should replace with actual ElevenLabs voice IDs
    return [
      { voiceName: 'Rachel (ElevenLabs)', lang: 'en-US', provider: 'elevenlabs', voiceId: '21m00Tcm4TlvDq8ikWAM', category: 'premium', quality: '⭐⭐⭐' },
      { voiceName: 'Josh (ElevenLabs)', lang: 'en-US', provider: 'elevenlabs', voiceId: 'TxGEqnHWrfWFTfGW9XjX', category: 'premium', quality: '⭐⭐⭐' },
      { voiceName: 'Nicole (ElevenLabs)', lang: 'en-US', provider: 'elevenlabs', voiceId: 'piTKgcLEGmPE4e6mEKli', category: 'premium', quality: '⭐⭐⭐' },
      { voiceName: 'Callum (ElevenLabs)', lang: 'en-GB', provider: 'elevenlabs', voiceId: 'N2lVS1w4EtoT3dr4eOWO', category: 'premium', quality: '⭐⭐⭐' }
    ];
  }

  getOpenAIVoices() {
    return [
      { voiceName: 'Alloy (OpenAI)', lang: 'en-US', provider: 'openai', voiceId: 'alloy', category: 'neural', quality: '⭐⭐' },
      { voiceName: 'Echo (OpenAI)', lang: 'en-US', provider: 'openai', voiceId: 'echo', category: 'neural', quality: '⭐⭐' },
      { voiceName: 'Fable (OpenAI)', lang: 'en-US', provider: 'openai', voiceId: 'fable', category: 'neural', quality: '⭐⭐' },
      { voiceName: 'Onyx (OpenAI)', lang: 'en-US', provider: 'openai', voiceId: 'onyx', category: 'neural', quality: '⭐⭐' },
      { voiceName: 'Nova (OpenAI)', lang: 'en-US', provider: 'openai', voiceId: 'nova', category: 'neural', quality: '⭐⭐' },
      { voiceName: 'Shimmer (OpenAI)', lang: 'en-US', provider: 'openai', voiceId: 'shimmer', category: 'neural', quality: '⭐⭐' }
    ];
  }

  getGoogleCloudVoices() {
    return [
      { voiceName: 'Journey (Google Cloud)', lang: 'en-US', provider: 'google-cloud', voiceId: 'en-US-Journey-D', category: 'neural', quality: '⭐⭐' },
      { voiceName: 'Studio (Google Cloud)', lang: 'en-US', provider: 'google-cloud', voiceId: 'en-US-Studio-O', category: 'neural', quality: '⭐⭐' },
      { voiceName: 'Wavenet A (Google Cloud)', lang: 'en-US', provider: 'google-cloud', voiceId: 'en-US-Wavenet-A', category: 'neural', quality: '⭐⭐' }
    ];
  }

  getAzureVoices() {
    return [
      { voiceName: 'Jenny (Azure)', lang: 'en-US', provider: 'azure', voiceId: 'en-US-JennyNeural', category: 'neural', quality: '⭐⭐' },
      { voiceName: 'Guy (Azure)', lang: 'en-US', provider: 'azure', voiceId: 'en-US-GuyNeural', category: 'neural', quality: '⭐⭐' },
      { voiceName: 'Aria (Azure)', lang: 'en-US', provider: 'azure', voiceId: 'en-US-AriaNeural', category: 'neural', quality: '⭐⭐' }
    ];
  }

  categorizeVoice(voiceName) {
    const name = voiceName.toLowerCase();
    
    // Premium cloud and high-quality system voices
    if (name.includes('neural') || name.includes('premium') || name.includes('wavenet') ||
        name.includes('cortana') || name.includes('siri') || 
        (name.includes('microsoft') && (name.includes('zira') || name.includes('david'))) ||
        name.includes('alex') || name.includes('samantha')) {
      return 'premium';
    }
    
    // Good quality voices
    if (name.includes('google') || name.includes('microsoft') || name.includes('enhanced') ||
        name.includes('natural') || name.includes('compact') || name.includes('system')) {
      return 'neural';
    }
    
    return 'standard';
  }

  async getSystemVoices() {
    return new Promise((resolve) => {
      // We need to get voices from a tab context since background scripts don't have direct Web Speech API access
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        if (tabs[0] && !tabs[0].url.startsWith('chrome://') && !tabs[0].url.startsWith('chrome-extension://')) {
          chrome.tabs.sendMessage(tabs[0].id, { action: 'getSystemVoices' }, (response) => {
            if (chrome.runtime.lastError || !response) {
              console.log('Could not get system voices from tab, using fallback');
              resolve(this.getSystemVoicesFallback());
            } else {
              console.log('Got system voices from tab:', response.length);
              resolve(response);
            }
          });
        } else {
          console.log('No suitable tab for system voices, using fallback');
          resolve(this.getSystemVoicesFallback());
        }
      });
    });
  }

  getSystemVoicesFallback() {
    // Fallback list of common high-quality system voices that are likely available
    const commonSystemVoices = [
      // Windows voices (Cortana and Microsoft voices)
      { voiceName: 'Microsoft Cortana (System)', lang: 'en-US', provider: 'system', category: 'premium', quality: '⭐⭐⭐', platform: 'Windows' },
      { voiceName: 'Microsoft Zira (System)', lang: 'en-US', provider: 'system', category: 'premium', quality: '⭐⭐⭐', platform: 'Windows' },
      { voiceName: 'Microsoft David (System)', lang: 'en-US', provider: 'system', category: 'premium', quality: '⭐⭐⭐', platform: 'Windows' },
      { voiceName: 'Microsoft Mark (System)', lang: 'en-US', provider: 'system', category: 'neural', quality: '⭐⭐', platform: 'Windows' },
      
      // macOS voices (including Siri-quality voices)
      { voiceName: 'Alex (System)', lang: 'en-US', provider: 'system', category: 'premium', quality: '⭐⭐⭐', platform: 'macOS' },
      { voiceName: 'Samantha (System)', lang: 'en-US', provider: 'system', category: 'premium', quality: '⭐⭐⭐', platform: 'macOS' },
      { voiceName: 'Victoria (System)', lang: 'en-US', provider: 'system', category: 'neural', quality: '⭐⭐', platform: 'macOS' },
      { voiceName: 'Allison (System)', lang: 'en-US', provider: 'system', category: 'neural', quality: '⭐⭐', platform: 'macOS' },
      
      // Generic system voice option (always available)
      { voiceName: 'System Default Voice', lang: 'en-US', provider: 'system', category: 'standard', quality: '⭐', platform: 'All' }
    ];
    
    return commonSystemVoices;
  }

  sendToTab(tabId, message) {
    if (tabId) {
      chrome.tabs.sendMessage(tabId, message).catch(error => {
        console.log('Could not send message to tab:', error);
      });
    }
  }

  async broadcastToAllTabs(message) {
    try {
      const tabs = await chrome.tabs.query({});
      tabs.forEach(tab => {
        this.sendToTab(tab.id, message);
      });
    } catch (error) {
      console.error('Error broadcasting to tabs:', error);
    }
  }

  // API Integration Functions
  async callElevenLabsAPI(text, voiceId) {
    console.log('ElevenLabs API call:', {
      voiceId,
      textLength: text.length,
      hasApiKey: !!this.settings.elevenLabsApiKey,
      apiKeyStart: this.settings.elevenLabsApiKey ? this.settings.elevenLabsApiKey.substring(0, 8) + '...' : 'none'
    });
    
    const response = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`, {
      method: 'POST',
      headers: {
        'Accept': 'audio/mpeg',
        'Content-Type': 'application/json',
        'xi-api-key': this.settings.elevenLabsApiKey
      },
      body: JSON.stringify({
        text: text,
        model_id: 'eleven_monolingual_v1',
        voice_settings: {
          stability: 0.5,
          similarity_boost: 0.5,
          style: 0.5,
          use_speaker_boost: true
        }
      })
    });

    if (!response.ok) {
      let errorDetails = response.statusText;
      try {
        const errorBody = await response.text();
        errorDetails = `${response.status} ${response.statusText} - ${errorBody}`;
      } catch (e) {
        errorDetails = `${response.status} ${response.statusText}`;
      }
      console.error('ElevenLabs API full error:', errorDetails);
      throw new Error(`ElevenLabs API error: ${errorDetails}`);
    }

    const audioBlob = await response.blob();
    // Convert blob to base64 for transfer to content script (URL.createObjectURL not available in service workers)
    const arrayBuffer = await audioBlob.arrayBuffer();
    const uint8Array = new Uint8Array(arrayBuffer);
    const base64Audio = btoa(String.fromCharCode(...uint8Array));
    return { audioData: base64Audio, mimeType: 'audio/mpeg' };
  }

  async callOpenAIAPI(text, voiceId) {
    const response = await fetch('https://api.openai.com/v1/audio/speech', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${this.settings.openaiApiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: 'tts-1',
        input: text,
        voice: voiceId,
        response_format: 'mp3',
        speed: this.settings.rate || 1.0
      })
    });

    if (!response.ok) {
      throw new Error(`OpenAI API error: ${response.statusText}`);
    }

    const audioBlob = await response.blob();
    // Convert blob to base64 for transfer to content script (URL.createObjectURL not available in service workers)
    const arrayBuffer = await audioBlob.arrayBuffer();
    const uint8Array = new Uint8Array(arrayBuffer);
    const base64Audio = btoa(String.fromCharCode(...uint8Array));
    return { audioData: base64Audio, mimeType: 'audio/mpeg' };
  }

  async callGoogleCloudAPI(text, voiceId) {
    const response = await fetch(`https://texttospeech.googleapis.com/v1/text:synthesize?key=${this.settings.googleCloudApiKey}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        input: { text: text },
        voice: {
          languageCode: 'en-US',
          name: voiceId
        },
        audioConfig: {
          audioEncoding: 'MP3',
          speakingRate: this.settings.rate || 1.0,
          pitch: this.settings.pitch || 0.0,
          volumeGainDb: (this.settings.volume - 1) * 6 || 0.0
        }
      })
    });

    if (!response.ok) {
      throw new Error(`Google Cloud API error: ${response.statusText}`);
    }

    const data = await response.json();
    const audioUrl = `data:audio/mp3;base64,${data.audioContent}`;
    return { audioUrl };
  }

  async callAzureAPI(text, voiceId) {
    const ssml = `
      <speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="en-US">
        <voice name="${voiceId}" style="general" rate="${(this.settings.rate || 1.0) * 100}%" pitch="${(this.settings.pitch || 1.0) * 100}%">
          ${text}
        </voice>
      </speak>
    `;

    const response = await fetch(`https://${this.settings.azureRegion || 'eastus'}.tts.speech.microsoft.com/cognitiveservices/v1`, {
      method: 'POST',
      headers: {
        'Ocp-Apim-Subscription-Key': this.settings.azureApiKey,
        'Content-Type': 'application/ssml+xml',
        'X-Microsoft-OutputFormat': 'audio-16khz-128kbitrate-mono-mp3'
      },
      body: ssml
    });

    if (!response.ok) {
      throw new Error(`Azure API error: ${response.statusText}`);
    }

    const audioBlob = await response.blob();
    // Convert blob to base64 for transfer to content script (URL.createObjectURL not available in service workers)
    const arrayBuffer = await audioBlob.arrayBuffer();
    const uint8Array = new Uint8Array(arrayBuffer);
    const base64Audio = btoa(String.fromCharCode(...uint8Array));
    return { audioData: base64Audio, mimeType: 'audio/mpeg' };
  }

  async playAudioFromURL(audioUrl, tabId) {
    this.isReading = true;
    this.sendToTab(tabId, { action: 'readingStarted' });
    
    // Send audio URL to content script for playback
    this.sendToTab(tabId, { 
      action: 'playAudio', 
      audioUrl: audioUrl
    });
  }

  async playAudioFromData(audioData, mimeType, tabId) {
    this.isReading = true;
    this.sendToTab(tabId, { action: 'readingStarted' });
    
    // Send audio data to content script for playback
    this.sendToTab(tabId, { 
      action: 'playAudioData', 
      audioData: audioData,
      mimeType: mimeType
    });
  }

  async testVoice(voiceName, text, settings) {
    try {
      // Temporarily update settings for testing
      const originalSettings = { ...this.settings };
      this.settings = { ...this.settings, ...settings, voice: voiceName };
      
      // Get voice info
      const allVoices = await this.getAvailableVoices();
      const selectedVoice = allVoices.find(voice => voice.voiceName === voiceName);
      
      if (!selectedVoice) {
        throw new Error('Voice not found');
      }

      // Test the voice based on provider
      switch (selectedVoice.provider) {
        case 'system':
          return await this.testSystemVoice(text, selectedVoice.voiceId || selectedVoice.voiceName);
        case 'elevenlabs':
          return await this.testElevenLabsVoice(text, selectedVoice.voiceId);
        case 'openai':
          return await this.testOpenAIVoice(text, selectedVoice.voiceId);
        case 'google-cloud':
          return await this.testGoogleCloudVoice(text, selectedVoice.voiceId);
        case 'azure':
          return await this.testAzureVoice(text, selectedVoice.voiceId);
        default:
          // Chrome TTS test
          return await this.testChromeVoice(text, voiceName);
      }
      
      // Restore original settings
      this.settings = originalSettings;
      
      return { success: true };
    } catch (error) {
      console.error('Voice test error:', error);
      return { success: false, error: error.message };
    }
  }

  async testElevenLabsVoice(text, voiceId) {
    if (!this.settings.elevenLabsApiKey) {
      throw new Error('ElevenLabs API key not configured');
    }
    
    console.log('Testing ElevenLabs voice with ID:', voiceId);
    const response = await this.callElevenLabsAPI(text, voiceId);
    
    // For testing, try to find a regular webpage tab (not extension popup)
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    console.log('Found tabs for testing:', tabs.map(t => ({ id: t.id, url: t.url })));
    
    // Look for a tab that's a regular webpage (not Chrome internal pages)
    const isValidWebpage = (tab) => {
      return tab.url && 
             !tab.url.startsWith('chrome-extension://') && 
             !tab.url.startsWith('chrome://') &&
             !tab.url.startsWith('edge://') &&
             !tab.url.startsWith('about:') &&
             (tab.url.startsWith('http://') || tab.url.startsWith('https://'));
    };
    
    let targetTab = tabs.find(isValidWebpage);
    
    if (!targetTab) {
      // If no regular webpage is active, try all tabs
      const allTabs = await chrome.tabs.query({ currentWindow: true });
      targetTab = allTabs.find(isValidWebpage);
      console.log('Searching all tabs for valid webpage:', allTabs.map(t => ({ id: t.id, url: t.url, valid: isValidWebpage(t) })));
    }
    
    if (targetTab) {
      console.log('Testing audio in tab:', targetTab.id, targetTab.url);
      try {
        if (response.audioUrl) {
          await this.playAudioFromURL(response.audioUrl, targetTab.id);
        } else if (response.audioData) {
          await this.playAudioFromData(response.audioData, response.mimeType, targetTab.id);
        }
        return { success: true, message: 'ElevenLabs voice test playing in active webpage' };
      } catch (error) {
        console.warn('Could not play in tab, but API call succeeded:', error.message);
        return { 
          success: true, 
          message: 'ElevenLabs API working! (Audio test requires an active webpage tab)' 
        };
      }
    } else {
      // API call succeeded but no suitable tab for playback
      console.log('ElevenLabs API call successful, but no webpage tab available for audio test');
      return { 
        success: true, 
        message: 'ElevenLabs API working! (Open a webpage to test audio playback)' 
      };
    }
  }

  async testOpenAIVoice(text, voiceId) {
    if (!this.settings.openaiApiKey) {
      throw new Error('OpenAI API key not configured');
    }
    
    const response = await this.callOpenAIAPI(text, voiceId);
    
    // Similar tab handling as ElevenLabs
    const isValidWebpage = (tab) => {
      return tab.url && 
             !tab.url.startsWith('chrome-extension://') && 
             !tab.url.startsWith('chrome://') &&
             !tab.url.startsWith('edge://') &&
             !tab.url.startsWith('about:') &&
             (tab.url.startsWith('http://') || tab.url.startsWith('https://'));
    };
    
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    let targetTab = tabs.find(isValidWebpage);
    
    if (!targetTab) {
      const allTabs = await chrome.tabs.query({ currentWindow: true });
      targetTab = allTabs.find(isValidWebpage);
    }
    
    if (targetTab) {
      try {
        if (response.audioUrl) {
          await this.playAudioFromURL(response.audioUrl, targetTab.id);
        } else if (response.audioData) {
          await this.playAudioFromData(response.audioData, response.mimeType, targetTab.id);
        }
        return { success: true, message: 'OpenAI voice test playing in active webpage' };
      } catch (error) {
        return { 
          success: true, 
          message: 'OpenAI API working! (Audio test requires an active webpage tab)' 
        };
      }
    } else {
      return { 
        success: true, 
        message: 'OpenAI API working! (Open a webpage to test audio playback)' 
      };
    }
  }

  async testSystemVoice(text, voiceName) {
    try {
      console.log('Testing system voice:', voiceName);
      
      // Find a suitable tab for testing
      const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
      const isValidWebpage = (tab) => {
        return tab.url && 
               !tab.url.startsWith('chrome-extension://') && 
               !tab.url.startsWith('chrome://') &&
               !tab.url.startsWith('edge://') &&
               !tab.url.startsWith('about:') &&
               (tab.url.startsWith('http://') || tab.url.startsWith('https://'));
      };
      
      let targetTab = tabs.find(isValidWebpage);
      
      if (!targetTab) {
        const allTabs = await chrome.tabs.query({ currentWindow: true });
        targetTab = allTabs.find(isValidWebpage);
        console.log('Searching all tabs for system voice test:', allTabs.map(t => ({ id: t.id, url: t.url, valid: isValidWebpage(t) })));
      }
      
      if (targetTab) {
        console.log('Testing system voice in tab:', targetTab.id, targetTab.url);
        
        // Test if content script is available first
        return new Promise((resolve) => {
          chrome.tabs.sendMessage(targetTab.id, { action: 'ping' }, (response) => {
            if (chrome.runtime.lastError) {
              console.log('Content script not available, trying to inject...');
              this.injectContentScriptAndTest(targetTab.id, text, voiceName, resolve);
            } else {
              // Content script is available, send the test message
              this.sendToTab(targetTab.id, { 
                action: 'readWithWebSpeech', 
                text: text,
                settings: {
                  ...this.settings,
                  voice: voiceName.replace(' (System)', '')
                }
              });
              resolve({ success: true, message: 'System voice test playing in active webpage' });
            }
          });
        });
      } else {
        return { 
          success: true, 
          message: 'System voice available! (Open a simple webpage like Google.com to test audio)' 
        };
      }
    } catch (error) {
      console.error('System voice test failed:', error);
      return { success: false, error: error.message };
    }
  }

  async injectContentScriptAndTest(tabId, text, voiceName, resolve) {
    try {
      // Try to inject content script
      await chrome.scripting.executeScript({
        target: { tabId: tabId },
        files: ['content.js']
      });
      
      // Wait a bit for script to initialize
      setTimeout(() => {
        chrome.tabs.sendMessage(tabId, { 
          action: 'readWithWebSpeech', 
          text: text,
          settings: {
            ...this.settings,
            voice: voiceName.replace(' (System)', '')
          }
        }, (response) => {
          if (chrome.runtime.lastError) {
            console.log('Still could not communicate with tab after injection');
            resolve({ 
              success: true, 
              message: 'System voice available! (Try opening a simple webpage like Google.com for testing)' 
            });
          } else {
            resolve({ success: true, message: 'System voice test playing in active webpage' });
          }
        });
      }, 500);
      
    } catch (injectionError) {
      console.log('Could not inject content script:', injectionError);
      resolve({ 
        success: true, 
        message: 'System voice available! (Some websites block extensions - try Google.com for testing)' 
      });
    }
  }

  async testGoogleCloudVoice(text, voiceId) {
    if (!this.settings.googleCloudApiKey) {
      throw new Error('Google Cloud API key not configured');
    }
    
    const response = await this.callGoogleCloudAPI(text, voiceId);
    const audio = new Audio(response.audioUrl);
    
    return new Promise((resolve, reject) => {
      audio.oncanplaythrough = () => {
        audio.play();
        resolve();
      };
      audio.onerror = () => reject(new Error('Audio playback failed'));
    });
  }

  async testAzureVoice(text, voiceId) {
    if (!this.settings.azureApiKey) {
      throw new Error('Azure API key not configured');
    }
    
    const response = await this.callAzureAPI(text, voiceId);
    const audio = new Audio(response.audioUrl);
    
    return new Promise((resolve, reject) => {
      audio.oncanplaythrough = () => {
        audio.play();
        resolve();
      };
      audio.onerror = () => reject(new Error('Audio playback failed'));
    });
  }

  async testChromeVoice(text, voiceName) {
    return new Promise((resolve, reject) => {
      const utteranceOptions = {
        voiceName: voiceName,
        rate: this.settings.rate,
        pitch: this.settings.pitch,
        volume: this.settings.volume,
        onEvent: (event) => {
          switch (event.type) {
            case 'start':
              resolve();
              break;
            case 'error':
              reject(new Error(event.errorMessage || 'Chrome TTS error'));
              break;
          }
        }
      };

      chrome.tts.speak(text, utteranceOptions);
    });
  }
}

// Initialize the TTS Manager
const ttsManager = new TTSManager();