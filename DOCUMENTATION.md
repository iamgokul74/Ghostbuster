# 👻 Ghost Subscription Hunter - MVP Documentation

## Overview

Ghost Subscription Hunter is a web application that helps users avoid unwanted subscription charges by detecting trial sign-ups from screenshots and automatically creating calendar reminders to cancel before billing.

---

## What Was Added

### 1. Enhanced OCR Validation
- **Subscription Keywords Detection**: The app now validates screenshots by looking for 45+ subscription-related keywords:
  - Trial keywords: "free trial", "try free", "days free"
  - Billing keywords: "renews on", "billing date", "will be charged"
  - Payment keywords: "then $", "/month", "billed monthly"
  
- **Confidence Score**: Shows a percentage indicating how likely the screenshot is a valid subscription screen based on keyword matches.

### 2. Natural Language Date Parsing
- **Absolute Date Detection**: Extracts dates like "Renews on March 15, 2024"
- **Relative Duration Parsing**: Handles "7 days free", "after 30 days", "1 month free"
- **Multiple Date Formats**: Supports DD/MM/YYYY, Month DD YYYY, and more

### 3. OCR Analysis UI
- **Raw Text Preview**: Users can view the extracted text with highlighted keywords
- **Detected Keywords Display**: Shows all subscription-related words found
- **Confidence Badge**: Visual indicator (High/Medium/Low) of detection quality

### 4. Improved Service Detection
- 40+ popular services recognized (Netflix, Spotify, Adobe, ChatGPT, etc.)
- Fallback brand name extraction for unknown services

---

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                        UI LAYER                              │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────┐  │
│  │ Upload Zone │  │ Results     │  │ Calendar Buttons    │  │
│  │ (Drag/Drop) │  │ (Editable)  │  │ (Google/Apple/ICS)  │  │
│  └─────────────┘  └─────────────┘  └─────────────────────┘  │
└────────────────────────────┬────────────────────────────────┘
                             │
┌────────────────────────────▼────────────────────────────────┐
│                       OCR LAYER                              │
│  ┌──────────────────────────────────────────────────────┐   │
│  │ Tesseract.js (client-side, browser-based)            │   │
│  │ - No server required                                  │   │
│  │ - 100% private (images never leave device)           │   │
│  └──────────────────────────────────────────────────────┘   │
└────────────────────────────┬────────────────────────────────┘
                             │
┌────────────────────────────▼────────────────────────────────┐
│                      PARSER LAYER                            │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────┐  │
│  │ Service     │  │ Date        │  │ Keyword             │  │
│  │ Detection   │  │ Extraction  │  │ Validation          │  │
│  └─────────────┘  └─────────────┘  └─────────────────────┘  │
└────────────────────────────┬────────────────────────────────┘
                             │
┌────────────────────────────▼────────────────────────────────┐
│                    CALENDAR LAYER                            │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────┐  │
│  │ Google Cal  │  │ Outlook     │  │ .ICS File           │  │
│  │ (URL)       │  │ (URL)       │  │ (Download)          │  │
│  └─────────────┘  └─────────────┘  └─────────────────────┘  │
└─────────────────────────────────────────────────────────────┘
```

---

## How OCR Works

### Process Flow:
1. **Image Upload**: User drops or selects a screenshot
2. **Tesseract.js Initialization**: Creates a web worker for OCR
3. **Text Recognition**: Analyzes image and extracts text
4. **Validation**: Checks for subscription-related keywords
5. **Parsing**: Extracts service name, trial duration, billing date
6. **Display**: Shows results with ability to edit/confirm

### Code Location:
- `app.js` lines 192-324: OCR processing and parsing
- `SUBSCRIPTION_KEYWORDS` array: All validation keywords
- `DATE_PATTERNS` array: Date extraction regex patterns

---

## How Reminders Are Generated

### Reminder Calculation Logic:
```javascript
// If absolute billing date found (e.g., "Renews March 15"):
reminderDate = billingDate - 1 day

// If relative duration found (e.g., "7 days free"):
trialEndDate = today + duration
reminderDate = trialEndDate - 1 day
```

### Calendar Event Format:
```
Title: 🚨 Cancel [ServiceName] - Trial Ending!
Description: Your [ServiceName] free trial is about to end. 
             Cancel now to avoid charges!
Reminders: 
  - 1 hour before
  - 1 day before
```

### Supported Calendar Formats:
1. **Google Calendar**: Opens pre-filled event creation URL
2. **Apple Calendar**: Downloads .ics file
3. **Outlook**: Opens Outlook web calendar with event details
4. **Generic .ics**: Universal format for any calendar app

---

## File Structure

```
e:\Ghost Subscription\
├── index.html          # Main UI with all components
├── styles.css          # Styling (1000+ lines, responsive)
├── app.js              # Core logic (500+ lines)
├── manifest.json       # PWA manifest
├── sw.js               # Service worker for offline
├── www/                # Web assets for Capacitor
├── android/            # Android project (Capacitor)
└── BUILD_APK.md        # APK build instructions
```

---

## Demo Flow

1. **Screenshot**: Take a screenshot of any "Start Free Trial" page
2. **Upload**: Drop or click to upload the image
3. **OCR Processing**: Watch the ghost hunt for subscription details
4. **Review Results**: 
   - Service name (editable)
   - Trial duration / billing date
   - Confidence score
   - Detected keywords
5. **Add Reminder**: Choose Google, Apple, or download .ics
6. **Get Reminded**: Cancel before you get charged!

---

## Technical Notes

### OCR Accuracy Tips:
- Clear, high-contrast screenshots work best
- Avoid partial screenshots (include full trial info)
- English text is most reliable

### Mock Data for Testing:
If OCR doesn't find data, defaults are:
- Service: "Unknown Service"
- Duration: 7 days
- Reminder: 6 days from today

### Browser Compatibility:
- Chrome 88+ ✅
- Firefox 85+ ✅
- Safari 14+ ✅
- Edge 88+ ✅

---

## Running the App

```bash
# Start local server
cd "e:\Ghost Subscription"
npx serve -l 3000

# Open in browser
http://localhost:3000
```

---

## Future Enhancements (Out of MVP Scope)

- [ ] Save subscription history (localStorage)
- [ ] Push notifications
- [ ] Multiple screenshot batch processing
- [ ] Direct calendar API integration (OAuth)
- [ ] Cloud sync across devices
- [ ] Subscription spending tracker

---

Built for Hackathon 2026 🏆
