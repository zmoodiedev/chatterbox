// Popup script for Reading Browser Extension
class PopupManager {
  constructor() {
    // Initialize with default settings to prevent undefined errors
    this.settings = {
      voice: 'Google UK English Female',
      rate: 1.0,
      pitch: 1.0,
      volume: 1.0
    };
    this.voices = [];
    this.init();
  }

  async init() {
    await this.loadSettings();
    await this.loadVoices();
    this.setupEventListeners();
    this.updateUI();
  }

  async loadSettings() {
    try {
      const response = await this.sendMessageToBackground({ action: 'getSettings' });
      this.settings = response || {
        voice: 'Google UK English Female',
        rate: 1.0,
        pitch: 1.0,
        volume: 1.0
      };
    } catch (error) {
      console.error('Error loading settings from background:', error);
      
      // Fallback: Load settings directly from storage
      try {
        const storageResult = await chrome.storage.sync.get(['ttsSettings']);
        const apiResult = await chrome.storage.sync.get([
          'elevenLabsApiKey', 'openaiApiKey', 'googleCloudApiKey', 
          'azureApiKey', 'azureRegion'
        ]);
        
        this.settings = {
          voice: 'Google UK English Female',
          rate: 1.0,
          pitch: 1.0,
          volume: 1.0,
          ...storageResult.ttsSettings,
          ...apiResult
        };
        
        console.log('Loaded settings from storage as fallback');
      } catch (storageError) {
        console.error('Error loading from storage:', storageError);
        // Final fallback
        this.settings = {
          voice: 'Google UK English Female',
          rate: 1.0,
          pitch: 1.0,
          volume: 1.0
        };
        this.showStatus('Using default settings', 'warning');
      }
    }
  }

  async loadVoices() {
    try {
      this.voices = await this.sendMessageToBackground({ action: 'getVoices' });
      console.log('Loaded voices from background:', this.voices.length, 'total');
      console.log('Voice providers:', [...new Set(this.voices.map(v => v.provider || 'chrome'))]);
      this.populateVoiceSelect();
    } catch (error) {
      console.error('Error loading voices from background:', error);
      console.log('Falling back to local voice generation...');
      
      // Fallback: Generate voices locally if background fails
      await this.loadVoicesLocally();
    }
  }

  async loadVoicesLocally() {
    try {
      console.log('Loading voices locally as fallback...');
      const allVoices = [];
      
      // Get Chrome TTS voices directly (Google voices only)
      const chromeVoices = await this.getChromeVoicesDirectly();
      console.log('Chrome voices loaded locally:', chromeVoices.length);
      allVoices.push(...chromeVoices);

      this.voices = allVoices;
      console.log('Total voices loaded locally:', this.voices.length);
      console.log('Local voice providers:', [...new Set(this.voices.map(v => v.provider || 'chrome'))]);
      this.populateVoiceSelect();
    } catch (error) {
      console.error('Error loading voices locally:', error);
      this.showStatus('Error loading voices', 'error');
    }
  }

  async getChromeVoicesDirectly() {
    return new Promise((resolve) => {
      if (chrome.tts) {
        chrome.tts.getVoices((voices) => {
          const qualityVoices = voices.filter(voice => 
            voice.lang && voice.lang.startsWith('en') && 
            (voice.voiceName.includes('Neural') || 
             voice.voiceName.includes('Premium') ||
             voice.voiceName.includes('Google') ||
             voice.remote === false)
          );
          
          const mappedVoices = (qualityVoices.length > 0 ? qualityVoices : voices).map(voice => ({
            ...voice,
            provider: 'chrome',
            category: this.categorizeVoice(voice.voiceName)
          }));
          
          resolve(mappedVoices);
        });
      } else {
        resolve([]);
      }
    });
  }

  async getCloudVoicesLocally() {
    const cloudVoices = [];
    
    // Load API keys directly from storage
    const apiKeys = await chrome.storage.sync.get([
      'elevenLabsApiKey', 'openaiApiKey', 'googleCloudApiKey', 
      'azureApiKey', 'azureRegion'
    ]);
    
    console.log('Local API keys check:', {
      elevenLabs: !!apiKeys.elevenLabsApiKey,
      openai: !!apiKeys.openaiApiKey,
      googleCloud: !!apiKeys.googleCloudApiKey,
      azure: !!apiKeys.azureApiKey
    });
    
    // ElevenLabs voices
    if (apiKeys.elevenLabsApiKey) {
      console.log('Adding ElevenLabs voices locally');
      cloudVoices.push(...this.getElevenLabsVoicesLocal());
    }
    
    // OpenAI voices
    if (apiKeys.openaiApiKey) {
      console.log('Adding OpenAI voices locally');
      cloudVoices.push(...this.getOpenAIVoicesLocal());
    }
    
    // Google Cloud voices
    if (apiKeys.googleCloudApiKey) {
      console.log('Adding Google Cloud voices locally');
      cloudVoices.push(...this.getGoogleCloudVoicesLocal());
    }
    
    // Azure voices
    if (apiKeys.azureApiKey) {
      console.log('Adding Azure voices locally');
      cloudVoices.push(...this.getAzureVoicesLocal());
    }
    
    return cloudVoices;
  }

  getElevenLabsVoicesLocal() {
    return [
      { voiceName: 'Rachel (ElevenLabs)', lang: 'en-US', provider: 'elevenlabs', voiceId: '21m00Tcm4TlvDq8ikWAM', category: 'premium', quality: '⭐⭐⭐' },
      { voiceName: 'Josh (ElevenLabs)', lang: 'en-US', provider: 'elevenlabs', voiceId: 'TxGEqnHWrfWFTfGW9XjX', category: 'premium', quality: '⭐⭐⭐' },
      { voiceName: 'Nicole (ElevenLabs)', lang: 'en-US', provider: 'elevenlabs', voiceId: 'piTKgcLEGmPE4e6mEKli', category: 'premium', quality: '⭐⭐⭐' },
      { voiceName: 'Callum (ElevenLabs)', lang: 'en-GB', provider: 'elevenlabs', voiceId: 'N2lVS1w4EtoT3dr4eOWO', category: 'premium', quality: '⭐⭐⭐' }
    ];
  }

  getOpenAIVoicesLocal() {
    return [
      { voiceName: 'Alloy (OpenAI)', lang: 'en-US', provider: 'openai', voiceId: 'alloy', category: 'neural', quality: '⭐⭐' },
      { voiceName: 'Echo (OpenAI)', lang: 'en-US', provider: 'openai', voiceId: 'echo', category: 'neural', quality: '⭐⭐' },
      { voiceName: 'Fable (OpenAI)', lang: 'en-US', provider: 'openai', voiceId: 'fable', category: 'neural', quality: '⭐⭐' },
      { voiceName: 'Onyx (OpenAI)', lang: 'en-US', provider: 'openai', voiceId: 'onyx', category: 'neural', quality: '⭐⭐' },
      { voiceName: 'Nova (OpenAI)', lang: 'en-US', provider: 'openai', voiceId: 'nova', category: 'neural', quality: '⭐⭐' },
      { voiceName: 'Shimmer (OpenAI)', lang: 'en-US', provider: 'openai', voiceId: 'shimmer', category: 'neural', quality: '⭐⭐' }
    ];
  }

  getGoogleCloudVoicesLocal() {
    return [
      { voiceName: 'Journey (Google Cloud)', lang: 'en-US', provider: 'google-cloud', voiceId: 'en-US-Journey-D', category: 'neural', quality: '⭐⭐' },
      { voiceName: 'Studio (Google Cloud)', lang: 'en-US', provider: 'google-cloud', voiceId: 'en-US-Studio-O', category: 'neural', quality: '⭐⭐' },
      { voiceName: 'Wavenet A (Google Cloud)', lang: 'en-US', provider: 'google-cloud', voiceId: 'en-US-Wavenet-A', category: 'neural', quality: '⭐⭐' }
    ];
  }

  getAzureVoicesLocal() {
    return [
      { voiceName: 'Jenny (Azure)', lang: 'en-US', provider: 'azure', voiceId: 'en-US-JennyNeural', category: 'neural', quality: '⭐⭐' },
      { voiceName: 'Guy (Azure)', lang: 'en-US', provider: 'azure', voiceId: 'en-US-GuyNeural', category: 'neural', quality: '⭐⭐' },
      { voiceName: 'Aria (Azure)', lang: 'en-US', provider: 'azure', voiceId: 'en-US-AriaNeural', category: 'neural', quality: '⭐⭐' }
    ];
  }

  categorizeVoice(voiceName) {
    if (voiceName.includes('Neural') || voiceName.includes('Premium')) return 'premium';
    if (voiceName.includes('Google') || voiceName.includes('Wavenet')) return 'neural';
    return 'standard';
  }

  populateVoiceSelect() {
    const voiceSelect = document.getElementById('voice-select');
    voiceSelect.innerHTML = '';

    // Add default option
    const defaultOption = document.createElement('option');
    defaultOption.value = 'default';
    defaultOption.textContent = 'Default System Voice';
    voiceSelect.appendChild(defaultOption);

    // Group voices by provider
    const groupedVoices = this.groupVoicesByProvider();
    
    Object.keys(groupedVoices).forEach(provider => {
      if (groupedVoices[provider].length > 0) {
        // Create optgroup
        const optgroup = document.createElement('optgroup');
        optgroup.label = this.getProviderLabel(provider);
        
        groupedVoices[provider].forEach(voice => {
          const option = document.createElement('option');
          option.value = voice.voiceName;
          option.textContent = `${voice.voiceName.replace(/\s*\([^)]*\)$/, '')} ${voice.quality || '⭐'}`;
          optgroup.appendChild(option);
        });
        
        voiceSelect.appendChild(optgroup);
      }
    });

    // Set current selection
    voiceSelect.value = this.settings.voice;
  }

  groupVoicesByProvider() {
    const groups = {
      chrome: [],
      elevenlabs: [],
      openai: [],
      'google-cloud': [],
      azure: []
    };

    this.voices.forEach(voice => {
      const provider = voice.provider || 'chrome';
      if (groups[provider]) {
        groups[provider].push(voice);
      } else {
        groups.chrome.push(voice);
      }
    });

    return groups;
  }

  getProviderLabel(provider) {
    const labels = {
      chrome: '🖥️ System Voices',
      elevenlabs: '🎤 ElevenLabs (Premium)',
      openai: '🤖 OpenAI',
      'google-cloud': '🏢 Google Cloud',
      azure: '🔷 Azure'
    };
    return labels[provider] || '🖥️ System Voices';
  }

  setupEventListeners() {
    // Voice selection
    document.getElementById('voice-select').addEventListener('change', (e) => {
      this.settings.voice = e.target.value;
      this.saveSettings();
    });

    // Rate slider
    const rateSlider = document.getElementById('rate-slider');
    const rateValue = document.getElementById('rate-value');
    rateSlider.addEventListener('input', (e) => {
      const value = parseFloat(e.target.value);
      this.settings.rate = value;
      rateValue.textContent = value.toFixed(1);
      this.saveSettings();
    });

    // Pitch slider
    const pitchSlider = document.getElementById('pitch-slider');
    const pitchValue = document.getElementById('pitch-value');
    pitchSlider.addEventListener('input', (e) => {
      const value = parseFloat(e.target.value);
      this.settings.pitch = value;
      pitchValue.textContent = value.toFixed(1);
      this.saveSettings();
    });

    // Volume slider
    const volumeSlider = document.getElementById('volume-slider');
    const volumeValue = document.getElementById('volume-value');
    volumeSlider.addEventListener('input', (e) => {
      const value = parseFloat(e.target.value);
      this.settings.volume = value;
      volumeValue.textContent = value.toFixed(1);
      this.saveSettings();
    });

    // Test voice button
    document.getElementById('test-voice').addEventListener('click', () => {
      this.testVoice();
    });

    // API management modal
    document.getElementById('manage-apis').addEventListener('click', () => {
      this.openAPIModal();
    });

    // Setup modal event listeners (with error checking)
    this.setupModalEventListeners();
  }

  updateUI() {
    // Update sliders and their values
    document.getElementById('rate-slider').value = this.settings.rate;
    document.getElementById('rate-value').textContent = this.settings.rate.toFixed(1);
    
    document.getElementById('pitch-slider').value = this.settings.pitch;
    document.getElementById('pitch-value').textContent = this.settings.pitch.toFixed(1);
    
    document.getElementById('volume-slider').value = this.settings.volume;
    document.getElementById('volume-value').textContent = this.settings.volume.toFixed(1);
    
    // Update voice selection
    document.getElementById('voice-select').value = this.settings.voice;
  }

  async saveSettings() {
    try {
      // Ensure settings object exists
      if (!this.settings || typeof this.settings !== 'object') {
        this.settings = {
          voice: 'Google UK English Female',
          rate: 1.0,
          pitch: 1.0,
          volume: 1.0
        };
      }
      
      // Save to Chrome storage directly for reliability
      await chrome.storage.sync.set({ ttsSettings: this.settings });
      
      // Also save API keys if they exist in settings
      const apiKeys = {};
      if (this.settings.elevenLabsApiKey) apiKeys.elevenLabsApiKey = this.settings.elevenLabsApiKey;
      if (this.settings.openaiApiKey) apiKeys.openaiApiKey = this.settings.openaiApiKey;
      if (this.settings.googleCloudApiKey) apiKeys.googleCloudApiKey = this.settings.googleCloudApiKey;
      if (this.settings.azureApiKey) apiKeys.azureApiKey = this.settings.azureApiKey;
      if (this.settings.azureRegion) apiKeys.azureRegion = this.settings.azureRegion;
      
      if (Object.keys(apiKeys).length > 0) {
        await chrome.storage.sync.set(apiKeys);
      }
      
      // Try to notify background script (but don't fail if it doesn't respond)
      try {
        await this.sendMessageToBackgroundWithTimeout({
          action: 'updateSettings',
          settings: this.settings
        }, 1000);
      } catch (error) {
        console.warn('Background script notification failed (not critical):', error.message);
        // Don't show error to user since settings were still saved
      }
      
      this.showStatus('Settings saved!', 'success');
    } catch (error) {
      console.error('Error saving settings:', error);
      this.showStatus('Error saving settings: ' + error.message, 'error');
    }
  }

  async testVoice() {
    try {
      const testText = "This is my voice. The quick brown fox jumps over the lazy dog.";
      
      // Find the selected voice info to determine provider
      const selectedVoice = this.voices.find(voice => voice.voiceName === this.settings.voice);
      
      if (selectedVoice && selectedVoice.provider && selectedVoice.provider !== 'chrome') {
        // For cloud voices, use the background script's testing mechanism
        await this.testCloudVoice(selectedVoice, testText);
      } else {
        // For Chrome/system voices, use Chrome TTS directly
        if (chrome.tts) {
          const utteranceOptions = {
            voiceName: this.settings.voice,
            rate: this.settings.rate,
            pitch: this.settings.pitch,
            volume: this.settings.volume,
            onEvent: (event) => {
              if (event.type === 'error') {
                this.showStatus('Voice test failed', 'error');
              } else if (event.type === 'start') {
                this.showStatus('Playing test audio...', 'success');
              }
            }
          };

          chrome.tts.speak(testText, utteranceOptions);
          this.showStatus('Testing voice...', 'info');
        } else {
          this.showStatus('TTS not available', 'error');
        }
      }
    } catch (error) {
      console.error('Error testing voice:', error);
      this.showStatus('Error testing voice', 'error');
    }
  }

  async testCloudVoice(voice, testText) {
    try {
      this.showStatus(`Testing ${voice.provider} voice...`, 'info');
      
      // Try background script first
      try {
        const response = await this.sendMessageToBackground({
          action: 'testVoice',
          voiceName: voice.voiceName,
          text: testText,
          settings: this.settings
        });
        
        if (response && response.success) {
          // Show different messages based on voice provider
          if (voice.provider === 'system') {
            if (response.message.includes('Google.com')) {
              this.showStatus('System voice available! Try opening Google.com in a new tab to test audio.', 'warning');
            } else {
              this.showStatus(response.message || 'System voice test successful!', 'success');
            }
          } else {
            this.showStatus(response.message || 'Test successful!', 'success');
          }
          return;
        } else {
          throw new Error(response?.error || 'Background test failed');
        }
      } catch (bgError) {
        console.warn('Background test failed:', bgError);
        
        // Provide specific guidance based on voice type
        if (voice.provider === 'system') {
          this.showStatus('System voice available! Open Google.com in a new tab to test audio playback.', 'warning');
        } else {
          this.showStatus(`${voice.provider} test failed - check API key and open a webpage`, 'error');
        }
      }
    } catch (error) {
      console.error(`Error testing ${voice.provider} voice:`, error);
      this.showStatus(`${voice.provider} test failed - check setup`, 'error');
    }
  }

  showStatus(message, type) {
    const statusElement = document.getElementById('status');
    statusElement.textContent = message;
    statusElement.className = `status ${type} show`;
    
    setTimeout(() => {
      statusElement.classList.remove('show');
    }, 3000);
  }

  setupModalEventListeners() {
    // These elements might not exist initially, so we'll set them up when opening the modal
    const closeBtn = document.getElementById('close-modal');
    const saveBtn = document.getElementById('save-apis');
    const testBtn = document.getElementById('test-apis');
    const modal = document.getElementById('api-modal');

    if (closeBtn && !closeBtn.hasAttribute('data-listener-added')) {
      closeBtn.addEventListener('click', () => {
        this.closeAPIModal();
      });
      closeBtn.setAttribute('data-listener-added', 'true');
    }

    if (saveBtn && !saveBtn.hasAttribute('data-listener-added')) {
      saveBtn.addEventListener('click', (e) => {
        console.log('Save API Keys button clicked'); // Debug log
        e.preventDefault();
        this.saveAPIKeys();
      });
      saveBtn.setAttribute('data-listener-added', 'true');
    }

    if (testBtn && !testBtn.hasAttribute('data-listener-added')) {
      testBtn.addEventListener('click', () => {
        this.testCloudVoices();
      });
      testBtn.setAttribute('data-listener-added', 'true');
    }

    if (modal && !modal.hasAttribute('data-listener-added')) {
      modal.addEventListener('click', (e) => {
        if (e.target.id === 'api-modal') {
          this.closeAPIModal();
        }
      });
      modal.setAttribute('data-listener-added', 'true');
    }
  }

  openAPIModal() {
    // Load existing API keys
    this.loadAPIKeys();
    document.getElementById('api-modal').style.display = 'flex';
    
    // Ensure modal event listeners are set up
    this.setupModalEventListeners();
  }

  closeAPIModal() {
    document.getElementById('api-modal').style.display = 'none';
  }

  async loadAPIKeys() {
    try {
      const result = await chrome.storage.sync.get([
        'elevenLabsApiKey', 'openaiApiKey', 'googleCloudApiKey', 
        'azureApiKey', 'azureRegion'
      ]);
      
      // Safely get input elements
      const elevenLabsInput = document.getElementById('elevenlabs-key');
      const openaiInput = document.getElementById('openai-key');
      const googleCloudInput = document.getElementById('google-cloud-key');
      const azureInput = document.getElementById('azure-key');
      const azureRegionInput = document.getElementById('azure-region');
      
      if (elevenLabsInput) elevenLabsInput.value = result.elevenLabsApiKey || '';
      if (openaiInput) openaiInput.value = result.openaiApiKey || '';
      if (googleCloudInput) googleCloudInput.value = result.googleCloudApiKey || '';
      if (azureInput) azureInput.value = result.azureApiKey || '';
      if (azureRegionInput) azureRegionInput.value = result.azureRegion || '';
      
      console.log('Loaded API keys from storage:', Object.keys(result).filter(key => result[key]));
    } catch (error) {
      console.error('Error loading API keys:', error);
    }
  }

  async saveAPIKeys() {
    console.log('saveAPIKeys function called'); // Debug log
    try {
      // Get API key values
      const elevenLabsKey = document.getElementById('elevenlabs-key');
      const openaiKey = document.getElementById('openai-key');
      const googleCloudKey = document.getElementById('google-cloud-key');
      const azureKey = document.getElementById('azure-key');
      const azureRegion = document.getElementById('azure-region');

      // Check if elements exist
      if (!elevenLabsKey || !openaiKey || !googleCloudKey || !azureKey || !azureRegion) {
        throw new Error('Modal input elements not found');
      }

      const apiKeys = {
        elevenLabsApiKey: elevenLabsKey.value.trim(),
        openaiApiKey: openaiKey.value.trim(),
        googleCloudApiKey: googleCloudKey.value.trim(),
        azureApiKey: azureKey.value.trim(),
        azureRegion: azureRegion.value.trim() || 'eastus'
      };

      console.log('Saving API keys:', Object.keys(apiKeys).filter(key => apiKeys[key])); // Debug log

      // Show saving status
      this.showStatus('Saving API keys...', 'info');

      // Save to Chrome storage directly (faster and more reliable)
      await chrome.storage.sync.set(apiKeys);
      
      // Ensure settings object exists before updating
      if (!this.settings || typeof this.settings !== 'object') {
        this.settings = {
          voice: 'Google UK English Female',
          rate: 1.0,
          pitch: 1.0,
          volume: 1.0
        };
      }
      
      // Update local settings object
      Object.assign(this.settings, apiKeys);
      
      // Try to notify background script with retry logic
      try {
        await this.updateBackgroundSettingsWithRetry(this.settings);
      } catch (error) {
        console.warn('Background notification failed, but continuing (API keys saved to storage)');
        // Don't fail the whole operation if background communication fails
      }

      // Refresh voices (force background script to reload settings first)
      console.log('Refreshing voices after API key save...');
      
      // Wait a moment for settings to propagate
      await new Promise(resolve => setTimeout(resolve, 500));
      
      await this.loadVoices();
      this.populateVoiceSelect();
      
      console.log('Available voices after refresh:', this.voices.length);
      console.log('ElevenLabs voices found:', this.voices.filter(v => v.provider === 'elevenlabs').length);
      
      this.showStatus('API keys saved successfully!', 'success');
      
      // Close modal after a short delay to show success message
      setTimeout(() => {
        this.closeAPIModal();
      }, 1500);
      
    } catch (error) {
      console.error('Error saving API keys:', error);
      this.showStatus('Error saving API keys: ' + error.message, 'error');
    }
  }

  async updateBackgroundSettingsWithRetry(settings, maxRetries = 3) {
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        console.log(`Attempting to update background settings (attempt ${attempt}/${maxRetries})`);
        
        const response = await this.sendMessageToBackgroundWithTimeout({
          action: 'updateSettings',
          settings: settings
        }, 2000); // 2 second timeout

        if (response && response.success) {
          console.log('Background settings updated successfully');
          return;
        } else {
          throw new Error('Background script returned failure');
        }
      } catch (error) {
        console.warn(`Background update attempt ${attempt} failed:`, error.message);
        
        if (error.message.includes('message port closed') || 
            error.message.includes('Extension context invalidated') ||
            error.message.includes('receiving end does not exist')) {
          
          if (attempt < maxRetries) {
            console.log(`Retrying in ${attempt * 500}ms...`);
            await new Promise(resolve => setTimeout(resolve, attempt * 500));
            continue;
          } else {
            console.log('Max retries reached, but settings were saved to storage');
            // Settings were already saved to chrome.storage, so this is not critical
            return;
          }
        } else {
          throw error; // Re-throw non-port-related errors
        }
      }
    }
  }

  async sendMessageToBackgroundWithTimeout(message, timeoutMs = 5000) {
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(new Error('Message timeout'));
      }, timeoutMs);

      chrome.runtime.sendMessage(message, (response) => {
        clearTimeout(timeout);
        if (chrome.runtime.lastError) {
          reject(chrome.runtime.lastError);
        } else {
          resolve(response);
        }
      });
    });
  }

  async testCloudVoices() {
    const testText = "Hello! This is a test of cloud-based voice synthesis.";
    const providers = ['elevenlabs', 'openai', 'google-cloud', 'azure'];
    
    for (const provider of providers) {
      const apiKeyField = document.getElementById(`${provider.replace('-', '')}-key`);
      if (apiKeyField && apiKeyField.value.trim()) {
        // Find a voice from this provider
        const voice = this.voices.find(v => v.provider === provider);
        if (voice) {
          this.showStatus(`Testing ${provider} voice...`, 'info');
          try {
            await this.testCloudVoice(voice, testText);
            this.showStatus(`${provider} voice test successful!`, 'success');
            break; // Test only the first available provider
          } catch (error) {
            console.error(`Error testing ${provider}:`, error);
            this.showStatus(`${provider} test failed - check API key`, 'error');
          }
        }
      }
    }
  }

  sendMessageToBackground(message) {
    return new Promise((resolve, reject) => {
      try {
        chrome.runtime.sendMessage(message, (response) => {
          if (chrome.runtime.lastError) {
            console.warn('Background message error:', chrome.runtime.lastError);
            reject(chrome.runtime.lastError);
          } else {
            resolve(response);
          }
        });
      } catch (error) {
        console.warn('Failed to send message to background:', error);
        reject(error);
      }
    });
  }
}

// Initialize popup when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
  new PopupManager();
});