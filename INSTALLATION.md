# 🚀 Quick Installation Guide

## Step 1: Generate Icons (Required)

Since PNG icons are required for Chrome extensions, you need to generate them:

1. **Open** `icons/create_icons.html` in your web browser
2. **Click** on each canvas (16x16, 48x48, 128x128) to download the PNG files
3. **Save** the downloaded files as:
   - `icon16.png` → `icons/icon16.png`
   - `icon48.png` → `icons/icon48.png`
   - `icon128.png` → `icons/icon128.png`

## Step 2: Install Extension

1. **Open Chrome** and go to `chrome://extensions/`
2. **Enable "Developer mode"** (toggle in top-right corner)
3. **Click "Load unpacked"**
4. **Select** the `ReadingBrowser` folder
5. **Pin the extension** from the Chrome toolbar

## Step 3: Test the Extension

1. **Go to any webpage** with text (try this page!)
2. **Select some text** by clicking and dragging
3. **Press `Ctrl+Shift+R`** to start reading
4. **Press `Ctrl+Shift+S`** to stop reading

## Step 4: Customize Settings

1. **Click the extension icon** in Chrome's toolbar
2. **Select your preferred voice** (Neural/Premium voices recommended)
3. **Adjust speed, pitch, and volume** to your liking
4. **Test with the "Test Voice" button**

## 🎯 Usage Tips

- **Best Voices**: Look for voices marked with ⭐ (Neural, Premium, Google)
- **Keyboard Shortcuts**: You can customize these in `chrome://extensions/shortcuts`
- **Visual Feedback**: Selected text will be highlighted while reading
- **Cross-Website**: Works on any website including local HTML files

## 🔧 Troubleshooting

**No sound?**
- Check system volume and Chrome sound settings
- Try different voices in the extension settings
- Test with the built-in voice test feature

**Shortcuts not working?**
- Check for conflicts in `chrome://extensions/shortcuts`
- Try using the extension popup instead

**Extension not loading?**
- Make sure all files are in the same folder
- Check that PNG icons are properly generated and placed
- Look for errors in `chrome://extensions/` (Developer mode)

---