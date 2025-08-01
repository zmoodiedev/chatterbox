# 🔊 Chatterbox - Text-to-Speech Chrome Extension

A Chrome browser extension that allows you to select text on any webpage and have it read aloud with realistic voices using simple keyboard shortcuts.

## ✨ Features

- **Easy Text Selection**: Select any text on a webpage and press `Ctrl+Shift+R` to start reading
- **Multiple Voice Sources**: 
  - Chrome's built-in TTS API (Neural, Premium, Google voices)
  - **🎤 ElevenLabs** - Ultra-realistic AI voices (similar to Sesame AI)
  - **🤖 OpenAI TTS** - High-quality neural voices
  - **🏢 Google Cloud** - Wavenet and Journey voices
  - **🔷 Azure Speech** - Microsoft's neural voices
- **Keyboard Shortcuts**: 
  - `Ctrl+Shift+R` - Read selected text
  - `Ctrl+Shift+S` - Stop reading
- **Voice Customization**: Adjust speaking rate, pitch, and volume
- **Visual Feedback**: Highlighted text while reading with animated progress indicator
- **Smart Fallback**: Uses Web Speech API as fallback if Chrome TTS is unavailable
- **Cross-Website**: Works on any website including local files
- **Cloud Voice Management**: Easy setup and configuration of premium voice providers

## 🚀 Installation

### Method 1: Developer Mode (Recommended)

1. **Download or Clone** this repository to your computer
2. **Open Chrome** and navigate to `chrome://extensions/`
3. **Enable Developer Mode** by toggling the switch in the top right corner
4. **Click "Load unpacked"** and select the folder containing the extension files
5. **Pin the extension** by clicking the puzzle piece icon in Chrome's toolbar and pinning "Reading Browser"

### Method 2: Manual Installation

1. Download the extension files
2. Create a new folder on your computer
3. Copy all extension files (`manifest.json`, `content.js`, `background.js`, `popup.html`, `popup.js`, `styles.css`, and `icons/` folder) into the new folder
4. Follow steps 2-5 from Method 1

## 📖 How to Use

1. **Navigate to any webpage** with text content
2. **Select the text** you want to hear by clicking and dragging
3. **Press `Ctrl+Shift+R`** to start reading the selected text
4. **Press `Ctrl+Shift+S`** to stop reading at any time
5. **Click the extension icon** to access voice settings and customization options

### Voice Settings

- **Voice Selection**: Choose from system and cloud voices (organized by provider)
- **Cloud Voice Management**: Click "⚙️ Manage Cloud Voices" to add premium providers
- **Speaking Rate**: Adjust how fast the text is read (0.5x to 2x speed)
- **Voice Pitch**: Modify the pitch of the voice (0.5x to 2x)
- **Volume**: Control the volume level (0% to 100%)
- **Test Voice**: Preview your settings with a sample text

### Cloud Voice Setup

1. **Click "⚙️ Manage Cloud Voices"** in the extension popup
2. **Add API keys** for your preferred providers:
   - ElevenLabs (highest quality, $5-99/month)
   - OpenAI ($15/1M characters)
   - Google Cloud ($4/1M characters)
   - Azure Speech ($4/1M characters)
3. **Save and test** your new voices
4. **Select premium voices** from the organized dropdown

📖 **Detailed setup instructions**: [Cloud Voice Setup Guide](CLOUD_VOICES_SETUP.md)

## 🎯 Supported Voices

### Built-in System Voices (Free)
- **Neural Voices** (Microsoft, Google)
- **Premium Voices** (System-specific)
- **Google Voices** (Cloud-based)
- **Local System Voices** (Built-in)

### Cloud Voice Providers (Premium)
- **🎤 ElevenLabs** (⭐⭐⭐) - Ultra-realistic AI voices, closest to Sesame AI quality
- **🤖 OpenAI TTS** (⭐⭐) - Alloy, Echo, Fable, Onyx, Nova, Shimmer
- **🏢 Google Cloud** (⭐⭐) - Journey, Studio, Wavenet voices
- **🔷 Azure Speech** (⭐⭐) - Jenny, Guy, Aria neural voices

> **💡 Want ultra-realistic voices?** Check out our [Cloud Voice Setup Guide](CLOUD_VOICES_SETUP.md) to add ElevenLabs and other premium providers!

## 🛠️ Technical Features

- **Multi-Provider Architecture**: Chrome TTS, ElevenLabs, OpenAI, Google Cloud, Azure
- **Intelligent Voice Routing**: Automatically selects the best available provider
- **Audio Streaming**: Efficient cloud voice synthesis and local playback
- **Web Speech API Fallback**: Ensures compatibility across different systems
- **Real-time Settings Sync**: Settings are saved and synced across Chrome sessions
- **Visual Feedback System**: Animated highlights and progress indicators
- **Error Handling**: Graceful fallbacks and user notifications
- **Performance Optimized**: Minimal resource usage and fast loading
- **Secure API Management**: Local storage of credentials with HTTPS encryption

## 🔧 Troubleshooting

### No Sound or Voice Not Working
1. Check your system volume and Chrome volume
2. Try selecting a different voice in the extension settings
3. Test with the "Test Voice" button in settings
4. Ensure your system has text-to-speech voices installed

### Keyboard Shortcuts Not Working
1. Check if another extension is using the same shortcuts
2. Go to `chrome://extensions/shortcuts` to view/modify shortcuts
3. Try clicking the extension icon and using the popup interface

### Extension Not Loading
1. Ensure all files are in the same folder
2. Check that `manifest.json` is present and valid
3. Try reloading the extension in `chrome://extensions/`
4. Check the browser console for any error messages

## 📋 File Structure

```
ReadingBrowser/
├── manifest.json          # Extension configuration
├── content.js             # Text selection and UI handling  
├── background.js          # Multi-provider TTS functionality
├── popup.html            # Settings interface with cloud voice management
├── popup.js              # Settings logic and API key management
├── styles.css            # Visual styling
├── icons/                # Extension icons
│   ├── icon16.png
│   ├── icon48.png
│   └── icon128.png
├── README.md             # Main documentation
├── INSTALLATION.md       # Quick setup guide
└── CLOUD_VOICES_SETUP.md # Premium voice providers guide
```

## 🔒 Permissions

The extension requests these permissions:
- **activeTab**: To access text content on the current webpage
- **storage**: To save your voice preferences and API keys (stored locally)
- **tts**: To use Chrome's text-to-speech functionality
- **host_permissions**: To work on all websites and access cloud TTS APIs
  - `https://api.elevenlabs.io/*` - ElevenLabs voice synthesis
  - `https://api.openai.com/*` - OpenAI TTS
  - `https://texttospeech.googleapis.com/*` - Google Cloud TTS
  - `https://*.tts.speech.microsoft.com/*` - Azure Speech Services

**Privacy Note**: API keys are stored locally in your browser and only used for voice synthesis.

## 🤝 Contributing

Feel free to submit issues, feature requests, or pull requests to improve the extension.

## 📄 License

This project is open source and available under the MIT License.

## 🆚 Version History

- **v1.0.0**: Initial release with core text-to-speech functionality, voice customization, and keyboard shortcuts

---

**Made with ❤️ for better web accessibility and reading experiences**