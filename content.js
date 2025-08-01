// Content script for Reading Browser Extension
class ReadingBrowser {
  constructor() {
    this.isReading = false;
    this.readingHighlight = null;
    this.visualHighlights = null;
    this.currentAudio = null;
    this.init();
  }

  init() {
    // Listen for keyboard shortcuts
    document.addEventListener('keydown', this.handleKeydown.bind(this));
    
    // Listen for messages from background script
    chrome.runtime.onMessage.addListener(this.handleMessage.bind(this));
    
    // Listen for text selection changes
    document.addEventListener('selectionchange', this.handleSelectionChange.bind(this));
    
    // Inject CSS styles
    this.injectStyles();
    
    console.log('Reading Browser extension loaded');
  }

  injectStyles() {
    if (!document.getElementById('reading-browser-styles')) {
      const style = document.createElement('style');
      style.id = 'reading-browser-styles';
      style.textContent = `
        .reading-browser-highlight {
          background-color: rgba(255, 255, 0, 0.4) !important;
          border-radius: 2px !important;
        }
        
        .reading-browser-visual-highlight {
          background-color: rgba(255, 255, 0, 0.3) !important;
          pointer-events: none !important;
          z-index: 9999 !important;
          border-radius: 2px !important;
          position: absolute !important;
        }
        
        .reading-browser-hint {
          position: fixed !important;
          top: 20px !important;
          right: 20px !important;
          background: rgba(0, 0, 0, 0.8) !important;
          color: white !important;
          padding: 10px 15px !important;
          border-radius: 5px !important;
          font-size: 14px !important;
          z-index: 10000 !important;
          font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif !important;
        }
        
        body.reading-browser-active {
          position: relative;
        }
      `;
      document.head.appendChild(style);
    }
  }

  handleKeydown(event) {
    // Check for Ctrl+Shift+R (read selection)
    if (event.ctrlKey && event.shiftKey && event.key === 'R') {
      event.preventDefault();
      this.readSelectedText();
    }
    
    // Check for Ctrl+Shift+S (stop reading)
    if (event.ctrlKey && event.shiftKey && event.key === 'S') {
      event.preventDefault();
      this.stopReading();
    }
  }

  handleMessage(message, sender, sendResponse) {
    switch (message.action) {
      case 'readingStarted':
        this.onReadingStarted();
        break;
      case 'readingStopped':
        this.onReadingStopped();
        break;
      case 'readingError':
        this.onReadingError(message.error);
        break;
      case 'readWithWebSpeech':
        this.readWithWebSpeechAPI(message.text, message.settings);
        break;
      case 'stopWebSpeech':
        this.stopWebSpeech();
        break;
      case 'triggerReadSelection':
        this.readSelectedText();
        break;
      case 'playAudio':
        this.playAudioFromURL(message.audioUrl);
        break;
      case 'playAudioData':
        this.playAudioFromData(message.audioData, message.mimeType);
        break;
      case 'getSystemVoices':
        this.getSystemVoicesFromBrowser().then(voices => {
          sendResponse(voices);
        });
        return true; // Keep message channel open for async response
      case 'ping':
        sendResponse({ status: 'ok' });
        break;
    }
  }

  handleSelectionChange() {
    const selection = window.getSelection();
    if (selection.toString().trim().length > 0) {
      this.showReadingHint();
    } else {
      this.hideReadingHint();
    }
  }

  readSelectedText() {
    const selection = window.getSelection();
    const selectedText = selection.toString().trim();
    
    if (!selectedText) {
      this.showNotification('Please select some text to read', 'warning');
      return;
    }

    // If already reading, stop reading first
    if (this.isReading) {
      this.stopReading();
      return;
    }

    // Highlight the selected text
    this.highlightSelection(selection);
    
    // Send text to background script for TTS with error handling
    this.sendToBackground({
      action: 'readText',
      text: selectedText
    });
  }

  stopReading() {
    // Stop local audio if playing
    this.stopAudio();
    this.stopWebSpeech();
    
    // Also notify background script with error handling
    this.sendToBackground({
      action: 'stopReading'
    });
  }

  sendToBackground(message) {
    try {
      if (chrome.runtime && chrome.runtime.sendMessage) {
        chrome.runtime.sendMessage(message, (response) => {
          if (chrome.runtime.lastError) {
            console.log('Background communication error (non-critical):', chrome.runtime.lastError.message);
          }
        });
      }
    } catch (error) {
      console.log('Extension context error (non-critical):', error.message);
    }
  }

  highlightSelection(selection) {
    try {
      // Remove any existing highlights first
      this.removeHighlight();
      
      if (selection.rangeCount === 0) {
        return;
      }

      const range = selection.getRangeAt(0);
      
      // Try simple highlight first
      if (this.canUseSurroundContents(range)) {
        const highlight = document.createElement('span');
        highlight.className = 'reading-browser-highlight';
        range.surroundContents(highlight);
        this.readingHighlight = highlight;
      } else {
        // Use visual highlighting for complex selections
        this.addVisualHighlight(range);
      }
    } catch (e) {
      console.log('Could not highlight selection:', e);
      // Continue without highlighting - reading will still work
    }
  }

  canUseSurroundContents(range) {
    try {
      // Check if range spans multiple elements or partially selects elements
      const startContainer = range.startContainer;
      const endContainer = range.endContainer;
      
      // If start and end are in the same text node, it's safe
      if (startContainer === endContainer && startContainer.nodeType === Node.TEXT_NODE) {
        return true;
      }
      
      // If it spans multiple nodes, don't use surroundContents
      return false;
    } catch (e) {
      return false;
    }
  }

  addVisualHighlight(range) {
    try {
      // Create a visual highlight overlay instead of modifying DOM
      const rects = range.getClientRects();
      const highlights = [];
      
      for (let rect of rects) {
        if (rect.width > 0 && rect.height > 0) {
          const highlight = document.createElement('div');
          highlight.className = 'reading-browser-visual-highlight';
          highlight.style.cssText = `
            position: absolute;
            background-color: rgba(255, 255, 0, 0.3);
            pointer-events: none;
            z-index: 9999;
            left: ${rect.left + window.scrollX}px;
            top: ${rect.top + window.scrollY}px;
            width: ${rect.width}px;
            height: ${rect.height}px;
            border-radius: 2px;
          `;
          document.body.appendChild(highlight);
          highlights.push(highlight);
        }
      }
      
      if (highlights.length > 0) {
        this.visualHighlights = highlights;
      }
    } catch (e) {
      console.log('Could not add visual highlight:', e);
    }
  }

  removeHighlight() {
    // Remove DOM-based highlight
    if (this.readingHighlight) {
      try {
        const parent = this.readingHighlight.parentNode;
        if (parent) {
          parent.replaceChild(
            document.createTextNode(this.readingHighlight.textContent),
            this.readingHighlight
          );
          parent.normalize();
        }
      } catch (e) {
        console.log('Error removing DOM highlight:', e);
      }
      this.readingHighlight = null;
    }
    
    // Remove visual highlights
    if (this.visualHighlights) {
      this.visualHighlights.forEach(highlight => {
        try {
          if (highlight.parentNode) {
            highlight.parentNode.removeChild(highlight);
          }
        } catch (e) {
          console.log('Error removing visual highlight:', e);
        }
      });
      this.visualHighlights = null;
    }
  }

  onReadingStarted() {
    this.isReading = true;
    this.showNotification('Reading started...', 'success');
    document.body.classList.add('reading-browser-active');
  }

  onReadingStopped() {
    this.isReading = false;
    this.removeHighlight();
    this.showNotification('Reading stopped', 'info');
    document.body.classList.remove('reading-browser-active');
  }

  onReadingError(error) {
    this.isReading = false;
    this.removeHighlight();
    this.showNotification(`Error: ${error}`, 'error');
    document.body.classList.remove('reading-browser-active');
  }

  showReadingHint() {
    if (!this.isReading && !document.querySelector('.reading-browser-hint')) {
      const hint = document.createElement('div');
      hint.className = 'reading-browser-hint';
      hint.textContent = 'Press Ctrl+Shift+R to read selected text';
      document.body.appendChild(hint);
      
      // Auto-hide after 3 seconds
      setTimeout(() => {
        if (hint.parentNode) {
          hint.parentNode.removeChild(hint);
        }
      }, 3000);
    }
  }

  hideReadingHint() {
    const hint = document.querySelector('.reading-browser-hint');
    if (hint) {
      hint.parentNode.removeChild(hint);
    }
  }

  showNotification(message, type = 'info') {
    // Remove existing notifications
    const existing = document.querySelectorAll('.reading-browser-notification');
    existing.forEach(el => el.remove());
    
    const notification = document.createElement('div');
    notification.className = `reading-browser-notification reading-browser-notification-${type}`;
    notification.textContent = message;
    
    document.body.appendChild(notification);
    
    // Auto-hide after 3 seconds
    setTimeout(() => {
      if (notification.parentNode) {
        notification.parentNode.removeChild(notification);
      }
    }, 3000);
  }

  readWithWebSpeechAPI(text, settings) {
    try {
      if (!('speechSynthesis' in window)) {
        throw new Error('Web Speech API not supported');
      }

      // Stop any current speech
      speechSynthesis.cancel();

      const utterance = new SpeechSynthesisUtterance(text);
      
      // Apply settings
      utterance.rate = settings.rate || 1.0;
      utterance.pitch = settings.pitch || 1.0;
      utterance.volume = settings.volume || 1.0;

      // Try to find the selected voice
      if (settings.voice) {
        const voices = speechSynthesis.getVoices();
        const selectedVoice = voices.find(voice => voice.name === settings.voice);
        if (selectedVoice) {
          utterance.voice = selectedVoice;
        }
      }

      // Event handlers
      utterance.onstart = () => {
        this.onReadingStarted();
      };

      utterance.onend = () => {
        this.onReadingStopped();
      };

      utterance.onerror = (event) => {
        this.onReadingError(`Speech synthesis error: ${event.error}`);
      };

      // Store reference for stopping
      this.currentUtterance = utterance;
      
      // Speak
      speechSynthesis.speak(utterance);

    } catch (error) {
      this.onReadingError(error.message);
    }
  }

  stopWebSpeech() {
    if ('speechSynthesis' in window) {
      speechSynthesis.cancel();
    }
    this.onReadingStopped();
  }

  async getSystemVoicesFromBrowser() {
    return new Promise((resolve) => {
      if (!('speechSynthesis' in window)) {
        console.log('Web Speech API not supported');
        resolve([]);
        return;
      }

      // Function to get voices
      const getVoices = () => {
        const allVoices = speechSynthesis.getVoices();
        console.log('Raw system voices found:', allVoices.length);
        
        // Filter and map to our format
        const systemVoices = allVoices
          .filter(voice => voice.lang && voice.lang.startsWith('en'))
          .map(voice => ({
            voiceName: `${voice.name} (System)`,
            lang: voice.lang,
            provider: 'system',
            voiceId: voice.name,
            category: this.categorizeSystemVoice(voice.name),
            quality: this.getVoiceQuality(voice.name),
            localService: voice.localService,
            default: voice.default
          }))
          .sort((a, b) => {
            // Sort by quality first, then alphabetically
            const qualityOrder = { '⭐⭐⭐': 3, '⭐⭐': 2, '⭐': 1 };
            const qualityDiff = (qualityOrder[b.quality] || 1) - (qualityOrder[a.quality] || 1);
            if (qualityDiff !== 0) return qualityDiff;
            return a.voiceName.localeCompare(b.voiceName);
          });

        console.log('Processed system voices:', systemVoices.length);
        resolve(systemVoices);
      };

      // Try to get voices immediately
      const voices = speechSynthesis.getVoices();
      if (voices.length > 0) {
        getVoices();
      } else {
        // If no voices loaded yet, wait for the voiceschanged event
        const handleVoicesChanged = () => {
          speechSynthesis.removeEventListener('voiceschanged', handleVoicesChanged);
          getVoices();
        };
        speechSynthesis.addEventListener('voiceschanged', handleVoicesChanged);
        
        // Fallback timeout in case voiceschanged never fires
        setTimeout(() => {
          speechSynthesis.removeEventListener('voiceschanged', handleVoicesChanged);
          getVoices();
        }, 2000);
      }
    });
  }

  categorizeSystemVoice(voiceName) {
    const name = voiceName.toLowerCase();
    
    // Premium system voices (Cortana, Siri-quality, high-end Microsoft/Apple voices)
    if (name.includes('cortana') || name.includes('zira') || name.includes('david') ||
        name.includes('alex') || name.includes('samantha') || name.includes('enhanced') ||
        name.includes('natural') || name.includes('premium')) {
      return 'premium';
    }
    
    // Good quality system voices
    if (name.includes('microsoft') || name.includes('google') || name.includes('compact') ||
        name.includes('eloquence') || name.includes('victoria') || name.includes('allison')) {
      return 'neural';
    }
    
    return 'standard';
  }

  getVoiceQuality(voiceName) {
    const name = voiceName.toLowerCase();
    
    // Premium quality indicators
    if (name.includes('cortana') || name.includes('zira') || name.includes('david') ||
        name.includes('alex') || name.includes('samantha') || name.includes('enhanced') ||
        name.includes('premium') || name.includes('natural')) {
      return '⭐⭐⭐';
    }
    
    // Good quality indicators
    if (name.includes('microsoft') || name.includes('google') || name.includes('compact') ||
        name.includes('eloquence') || name.includes('victoria') || name.includes('allison')) {
      return '⭐⭐';
    }
    
    return '⭐';
  }

  playAudioFromURL(audioUrl) {
    try {
      // Stop any existing audio
      if (this.currentAudio) {
        this.currentAudio.pause();
        this.currentAudio = null;
      }

      // Create and play new audio
      const audio = new Audio(audioUrl);
      this.currentAudio = audio;
      
      audio.onloadstart = () => {
        this.onReadingStarted();
      };
      
      audio.onended = () => {
        this.onReadingStopped();
        this.currentAudio = null;
        // Clean up object URL
        if (audioUrl.startsWith('blob:')) {
          URL.revokeObjectURL(audioUrl);
        }
      };
      
      audio.onerror = (error) => {
        this.onReadingError('Failed to play audio');
        this.currentAudio = null;
      };

      // Set volume based on settings
      audio.volume = this.settings?.volume || 1.0;
      
      audio.play().catch(error => {
        this.onReadingError('Audio playback failed: ' + error.message);
      });

    } catch (error) {
      this.onReadingError('Audio setup failed: ' + error.message);
    }
  }

  playAudioFromData(base64AudioData, mimeType) {
    try {
      console.log('Content script: Playing audio from base64 data, size:', base64AudioData.length);
      
      // Stop any existing audio
      if (this.currentAudio) {
        this.currentAudio.pause();
        this.currentAudio = null;
      }

      // Convert base64 to blob
      const binaryString = atob(base64AudioData);
      const bytes = new Uint8Array(binaryString.length);
      for (let i = 0; i < binaryString.length; i++) {
        bytes[i] = binaryString.charCodeAt(i);
      }
      
      const audioBlob = new Blob([bytes], { type: mimeType });
      const audioUrl = URL.createObjectURL(audioBlob);

      // Create and play new audio
      const audio = new Audio(audioUrl);
      this.currentAudio = audio;
      
      audio.onloadstart = () => {
        this.onReadingStarted();
      };
      
      audio.onended = () => {
        this.onReadingStopped();
        this.currentAudio = null;
        // Clean up object URL
        URL.revokeObjectURL(audioUrl);
      };
      
      audio.onerror = (error) => {
        this.onReadingError('Failed to play audio from data');
        this.currentAudio = null;
        URL.revokeObjectURL(audioUrl);
      };
      
      // Set volume from settings
      audio.volume = this.settings?.volume || 1.0;
      
      audio.play().catch(error => {
        this.onReadingError('Audio playback failed: ' + error.message);
        URL.revokeObjectURL(audioUrl);
      });
    } catch (error) {
      this.onReadingError('Audio data processing failed: ' + error.message);
    }
  }

  stopAudio() {
    if (this.currentAudio) {
      this.currentAudio.pause();
      this.currentAudio = null;
      this.onReadingStopped();
    }
  }
}

// Initialize the extension
if (typeof window !== 'undefined') {
  new ReadingBrowser();
}