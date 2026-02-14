/**
 * Ghost Subscription Hunter - MVP
 * Screenshot-to-reminder tool for free trial cancellations
 * 
 * Architecture:
 * - UI Layer: DOM manipulation and user interactions
 * - OCR Layer: Tesseract.js for text extraction
 * - Parser Layer: Service detection, date extraction, validation
 * - Calendar Layer: Google Calendar, .ics file generation
 */

// ============================================
// CONFIGURATION & CONSTANTS
// ============================================

// Keywords that indicate a valid subscription/trial screenshot
const SUBSCRIPTION_KEYWORDS = [
    'free trial',
    'trial period',
    'start trial',
    'begin trial',
    'try free',
    'try for free',
    'days free',
    'renews on',
    'renews at',
    'renewal date',
    'billing date',
    'next billing',
    'charged on',
    'will be charged',
    'after trial',
    'subscription starts',
    'subscribe for',
    'cancel anytime',
    'cancel before',
    'auto-renew',
    'automatically renew',
    'then ₹',
    'then $',
    'then €',
    '/month',
    '/year',
    'per month',
    'per year',
    'monthly',
    'annually',
    'billed monthly',
    'billed annually',
    'payment method',
    'credit card',
    'debit card',
    'autopay',
    'auto-pay',
    'start date',
    'end date',
    'debit on',
    'frequency',
    'payment completed'
];

// Date extraction patterns for natural language
const DATE_PATTERNS = [
    // PRIORITY 1: Explicit End/Renewal Dates
    // "End date 31 Dec 2036"
    { pattern: /(?:end|expiry)\s*date\s*(\d{1,2}\s+[A-Za-z]+\s+\d{4})/i, type: 'absolute' },
    // "Renews on March 15, 2024"
    { pattern: /renews?\s+(?:on\s+)?([A-Za-z]+\s+\d{1,2},?\s+\d{4})/i, type: 'absolute' },
    // "Trial ends on Feb 20"
    { pattern: /trial\s+ends?\s+(?:on\s+)?([A-Za-z]+\s+\d{1,2})/i, type: 'absolute' },
    // "Expires: 20 Feb 2024"
    { pattern: /expires?:?\s*(\d{1,2}\s+[A-Za-z]+\s+\d{4})/i, type: 'absolute' },
    // "Until March 1st"
    { pattern: /until\s+([A-Za-z]+\s+\d{1,2}(?:st|nd|rd|th)?)/i, type: 'absolute' },
    // "Billing date: 15/03/2024"
    { pattern: /(?:billing|renewal|charged?)\s*(?:date)?:?\s*(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4})/i, type: 'absolute' },

    // PRIORITY 2: Start Dates (Fallback)
    // "Start date 21 Jan 2026"
    { pattern: /(?:start|begin)\s*date\s*(\d{1,2}\s+[A-Za-z]+\s+\d{4})/i, type: 'absolute' },
    // "Debit on 21 Jan 2026"
    { pattern: /(?:debit|bill)\s*on\s*(\d{1,2}\s+[A-Za-z]+\s+\d{4})/i, type: 'absolute' },

    // PRIORITY 3: Standalone Dates
    // "21 Jan 2026" (Standalone date line if context matches)
    { pattern: /^(\d{1,2}\s+[A-Za-z]+\s+\d{4})$/m, type: 'absolute' },

    // RELATIVE PATTERNS
    // "After 7 days, then ₹199/month"
    { pattern: /after\s+(\d+)\s*days?/i, type: 'relative', unit: 'days' },
    // "7 days free, then..."
    { pattern: /(\d+)\s*days?\s*free/i, type: 'relative', unit: 'days' },
    // "Free for 30 days"
    { pattern: /free\s+for\s+(\d+)\s*days?/i, type: 'relative', unit: 'days' },
    // "1 month free"
    { pattern: /(\d+)\s*months?\s*free/i, type: 'relative', unit: 'months' },
    // "Free for 1 month"
    { pattern: /free\s+for\s+(\d+)\s*months?/i, type: 'relative', unit: 'months' },
    // "2 weeks free"
    { pattern: /(\d+)\s*weeks?\s*free/i, type: 'relative', unit: 'weeks' }
];

// State for OCR results
let ocrState = {
    rawText: '',
    isValidSubscription: false,
    confidence: 0,
    detectedKeywords: [],
    serviceName: '',
    billingDate: null,
    trialDuration: null
};

// DOM Elements
const uploadZone = document.getElementById('upload-zone');
const fileInput = document.getElementById('file-input');
const previewZone = document.getElementById('preview-zone');
const previewImage = document.getElementById('preview-image');
const removeBtn = document.getElementById('remove-btn');
const processingZone = document.getElementById('processing-zone');
const progressFill = document.getElementById('progress-fill');
const resultsSection = document.getElementById('results-section');
const heroSection = document.querySelector('.hero');

// Form inputs
const serviceNameInput = document.getElementById('service-name');
const trialDurationInput = document.getElementById('trial-duration');
const reminderDateInput = document.getElementById('reminder-date');
const reminderTimeInput = document.getElementById('reminder-time');

// Calendar buttons
const btnGoogle = document.getElementById('btn-google');
const btnApple = document.getElementById('btn-apple');

const resetBtn = document.getElementById('reset-btn');

// Popular service patterns for detection
const servicePatterns = [
    { pattern: /netflix/i, name: 'Netflix' },
    { pattern: /spotify/i, name: 'Spotify' },
    { pattern: /hulu/i, name: 'Hulu' },
    { pattern: /disney\s*\+?/i, name: 'Disney+' },
    { pattern: /amazon\s*prime/i, name: 'Amazon Prime' },
    { pattern: /hbo\s*max/i, name: 'HBO Max' },
    { pattern: /apple\s*(tv|music|one)/i, name: 'Apple Services' },
    { pattern: /youtube\s*(premium|music)/i, name: 'YouTube Premium' },
    { pattern: /paramount/i, name: 'Paramount+' },
    { pattern: /peacock/i, name: 'Peacock' },
    { pattern: /audible/i, name: 'Audible' },
    { pattern: /kindle\s*unlimited/i, name: 'Kindle Unlimited' },
    { pattern: /adobe/i, name: 'Adobe Creative Cloud' },
    { pattern: /microsoft\s*365/i, name: 'Microsoft 365' },
    { pattern: /dropbox/i, name: 'Dropbox' },
    { pattern: /canva/i, name: 'Canva Pro' },
    { pattern: /grammarly/i, name: 'Grammarly' },
    { pattern: /notion/i, name: 'Notion' },
    { pattern: /slack/i, name: 'Slack' },
    { pattern: /zoom/i, name: 'Zoom' },
    { pattern: /linkedin\s*(premium|learning)/i, name: 'LinkedIn Premium' },
    { pattern: /skillshare/i, name: 'Skillshare' },
    { pattern: /masterclass/i, name: 'MasterClass' },
    { pattern: /coursera/i, name: 'Coursera' },
    { pattern: /headspace/i, name: 'Headspace' },
    { pattern: /calm/i, name: 'Calm' },
    { pattern: /peloton/i, name: 'Peloton' },
    { pattern: /strava/i, name: 'Strava' },
    { pattern: /duolingo/i, name: 'Duolingo Plus' },
    { pattern: /chatgpt|openai/i, name: 'ChatGPT Plus' },
    { pattern: /midjourney/i, name: 'Midjourney' },
    { pattern: /figma/i, name: 'Figma' },
    { pattern: /webflow/i, name: 'Webflow' },
    { pattern: /shopify/i, name: 'Shopify' },
    { pattern: /squarespace/i, name: 'Squarespace' },
    { pattern: /wix/i, name: 'Wix' },
    { pattern: /mailchimp/i, name: 'Mailchimp' },
    { pattern: /nordvpn/i, name: 'NordVPN' },
    { pattern: /expressvpn/i, name: 'ExpressVPN' },
    { pattern: /1password/i, name: '1Password' },
    { pattern: /lastpass/i, name: 'LastPass' },
    { pattern: /dashlane/i, name: 'Dashlane' },
    { pattern: /google\s*play/i, name: 'Google Play' }
];

// Trial duration patterns (enhanced)
const durationPatterns = [
    // Specific patterns first
    { pattern: /free\s*for\s*(\d+)\s*day/i, unit: 'days' },
    { pattern: /(\d+)\s*-?\s*day\s*free/i, unit: 'days' },
    { pattern: /(\d+)\s*-?\s*day\s*trial/i, unit: 'days' },
    { pattern: /try\s*(\d+)\s*days?/i, unit: 'days' },
    { pattern: /(\d+)\s*days?\s*(?:free\s+)?trial/i, unit: 'days' },
    { pattern: /free\s*for\s*(\d+)\s*months?/i, unit: 'months' },
    { pattern: /(\d+)\s*months?\s*free/i, unit: 'months' },
    { pattern: /free\s*for\s*(\d+)\s*weeks?/i, unit: 'weeks' },
    { pattern: /(\d+)\s*weeks?\s*free/i, unit: 'weeks' },
    // Word numbers
    { pattern: /one\s*week/i, unit: 'weeks', value: 1 },
    { pattern: /two\s*weeks?/i, unit: 'weeks', value: 2 },
    { pattern: /one\s*month/i, unit: 'months', value: 1 },
    { pattern: /three\s*months?/i, unit: 'months', value: 3 },
    // Common durations
    { pattern: /30[\s-]*day/i, unit: 'days', value: 30 },
    { pattern: /14[\s-]*day/i, unit: 'days', value: 14 },
    { pattern: /7[\s-]*day/i, unit: 'days', value: 7 },
    { pattern: /3[\s-]*day/i, unit: 'days', value: 3 },
    // Generic patterns last
    { pattern: /(\d+)\s*day/i, unit: 'days' },
    { pattern: /(\d+)\s*week/i, unit: 'weeks' },
    { pattern: /(\d+)\s*month/i, unit: 'months' }
];

// State
let currentFile = null;

// Initialize
function init() {
    setupEventListeners();
    setDefaultDate();
}

function setupEventListeners() {
    // Upload zone click
    uploadZone.addEventListener('click', () => fileInput.click());

    // File input change
    fileInput.addEventListener('change', handleFileSelect);

    // Drag and drop
    uploadZone.addEventListener('dragover', handleDragOver);
    uploadZone.addEventListener('dragleave', handleDragLeave);
    uploadZone.addEventListener('drop', handleDrop);

    // Remove button
    removeBtn.addEventListener('click', resetUpload);

    // Calendar buttons
    btnGoogle.addEventListener('click', () => addToGoogleCalendar());
    btnApple.addEventListener('click', () => downloadICS());


    // Reset button
    resetBtn.addEventListener('click', resetAll);
}

function setDefaultDate() {
    const today = new Date();
    today.setDate(today.getDate() + 7); // Default to 7 days from now
    reminderDateInput.value = formatDateForInput(today);
}

function formatDateForInput(date) {
    return date.toISOString().split('T')[0];
}

// File handling
function handleFileSelect(e) {
    const file = e.target.files[0];
    if (file) processFile(file);
}

function handleDragOver(e) {
    e.preventDefault();
    e.stopPropagation();
    uploadZone.classList.add('drag-over');
}

function handleDragLeave(e) {
    e.preventDefault();
    e.stopPropagation();
    uploadZone.classList.remove('drag-over');
}

function handleDrop(e) {
    e.preventDefault();
    e.stopPropagation();
    uploadZone.classList.remove('drag-over');

    const file = e.dataTransfer.files[0];
    if (file && file.type.startsWith('image/')) {
        processFile(file);
    }
}

function processFile(file) {
    currentFile = file;

    // Show preview
    const reader = new FileReader();
    reader.onload = (e) => {
        previewImage.src = e.target.result;
        uploadZone.classList.add('hidden');
        previewZone.classList.remove('hidden');

        // Start OCR after a short delay
        setTimeout(() => startOCR(e.target.result), 500);
    };
    reader.readAsDataURL(file);
}

function resetUpload() {
    currentFile = null;
    fileInput.value = '';
    previewImage.src = '';
    previewZone.classList.add('hidden');
    processingZone.classList.add('hidden');
    uploadZone.classList.remove('hidden');
    progressFill.style.width = '0%';
}

// OCR Processing
async function startOCR(imageData) {
    // Hide preview, show processing
    previewZone.classList.add('hidden');
    processingZone.classList.remove('hidden');

    try {
        // Initialize Tesseract worker with v5 compatible options
        // In Tesseract.js v5, logger is passed in workerParams within the options object
        const worker = await Tesseract.createWorker('eng', 1, {
            workerPath: 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/worker.min.js',
            corePath: 'https://cdn.jsdelivr.net/npm/tesseract.js-core@5/tesseract-core.wasm.js',
        });

        // Set up progress tracking - in v5 we need to use setProgressHandler or track during recognize
        let lastProgress = 0;
        const updateProgress = (progress) => {
            const percent = Math.round(progress * 100);
            if (percent > lastProgress) {
                lastProgress = percent;
                progressFill.style.width = `${percent}%`;
            }
        };

        // Animate progress bar while waiting (since v5 doesn't have granular progress callbacks)
        const progressInterval = setInterval(() => {
            if (lastProgress < 90) {
                lastProgress += 2;
                progressFill.style.width = `${lastProgress}%`;
            }
        }, 100);

        // Perform OCR
        const { data: { text } } = await worker.recognize(imageData);

        // Stop progress animation and set to 100%
        clearInterval(progressInterval);
        progressFill.style.width = '100%';

        // Terminate worker
        await worker.terminate();

        // Process results
        processOCRResults(text);

    } catch (error) {
        console.error('OCR Error:', error);
        // Show error state and allow retry
        processingZone.classList.add('hidden');
        uploadZone.classList.remove('hidden');
        alert('Error processing image. Please try again with a clearer screenshot.');
    }
}

function processOCRResults(text) {
    console.log('OCR Text:', text);

    // Store raw text in state
    ocrState.rawText = text;

    // Validate if this is a subscription screenshot
    const validation = validateSubscriptionScreenshot(text);
    ocrState.isValidSubscription = validation.isValid;
    ocrState.confidence = validation.confidence;
    ocrState.detectedKeywords = validation.keywords;

    // Extract service name
    const serviceName = detectServiceName(text);
    ocrState.serviceName = serviceName;
    serviceNameInput.value = serviceName;

    // Try to extract absolute billing date first
    const billingDate = extractBillingDate(text);

    // Extract trial duration
    const trialInfo = detectTrialDuration(text);
    ocrState.trialDuration = trialInfo;

    if (billingDate) {
        // If we found an absolute date, use it
        let targetDate = new Date(billingDate);
        const today = new Date();

        // If the detected date is in the past (e.g., "Start Date" from last month),
        // project it forward assuming a monthly cycle until we reach a future date.
        if (targetDate < today) {
            // Keep adding months until we find the next future date
            while (targetDate <= today) {
                targetDate.setMonth(targetDate.getMonth() + 1);
            }
        }

        ocrState.billingDate = targetDate;
        trialDurationInput.value = formatDateDisplay(targetDate);

        // Reminder 1 day before billing
        const reminderDate = new Date(targetDate);
        reminderDate.setDate(reminderDate.getDate() - 1);
        reminderDateInput.value = formatDateForInput(reminderDate);
    } else if (trialInfo) {
        trialDurationInput.value = `${trialInfo.value} ${trialInfo.unit}`;
        const reminderDate = calculateReminderDate(trialInfo);
        reminderDateInput.value = formatDateForInput(reminderDate);
    }

    // Update raw text preview if element exists
    updateRawTextPreview(text, validation);

    // Hide processing, show results
    processingZone.classList.add('hidden');
    heroSection.classList.add('hidden');
    resultsSection.classList.remove('hidden');

    // Scroll to results
    resultsSection.scrollIntoView({ behavior: 'smooth' });
}

// Validate if screenshot contains subscription-related content
function validateSubscriptionScreenshot(text) {
    const lowerText = text.toLowerCase();
    const foundKeywords = [];

    for (const keyword of SUBSCRIPTION_KEYWORDS) {
        if (lowerText.includes(keyword.toLowerCase())) {
            foundKeywords.push(keyword);
        }
    }

    // Calculate confidence based on keyword matches
    const confidence = Math.min(foundKeywords.length * 20, 100);
    const isValid = foundKeywords.length >= 1;

    return {
        isValid,
        confidence,
        keywords: foundKeywords
    };
}

// Extract absolute billing/renewal date from text
function extractBillingDate(text) {
    for (const datePattern of DATE_PATTERNS) {
        const match = text.match(datePattern.pattern);
        if (match && datePattern.type === 'absolute') {
            const parsedDate = parseNaturalDate(match[1]);
            if (parsedDate) {
                return parsedDate;
            }
        }
    }
    return null;
}

// Parse natural language date strings
function parseNaturalDate(dateStr) {
    // Try native Date parsing first
    let date = new Date(dateStr);
    if (!isNaN(date.getTime()) && date.getFullYear() > 2020) {
        return date;
    }

    // Handle "March 15" without year - assume current/next year
    const monthDayMatch = dateStr.match(/([A-Za-z]+)\s+(\d{1,2})(?:st|nd|rd|th)?/);
    if (monthDayMatch) {
        const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
        const monthIndex = months.findIndex(m => monthDayMatch[1].toLowerCase().startsWith(m));
        if (monthIndex !== -1) {
            const day = parseInt(monthDayMatch[2]);
            const now = new Date();
            let year = now.getFullYear();
            date = new Date(year, monthIndex, day);
            // If date is in the past, use next year
            if (date < now) {
                date = new Date(year + 1, monthIndex, day);
            }
            return date;
        }
    }

    // Handle DD/MM/YYYY or DD-MM-YYYY
    const dmyMatch = dateStr.match(/(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})/);
    if (dmyMatch) {
        let [, day, month, year] = dmyMatch;
        if (year.length === 2) year = '20' + year;
        return new Date(parseInt(year), parseInt(month) - 1, parseInt(day));
    }

    return null;
}

// Format date for display
function formatDateDisplay(date) {
    const options = { month: 'short', day: 'numeric', year: 'numeric' };
    return `Billing: ${date.toLocaleDateString('en-US', options)}`;
}

// Update raw text preview in UI
function updateRawTextPreview(text, validation) {
    const previewEl = document.getElementById('ocr-raw-text');
    const confidenceEl = document.getElementById('ocr-confidence');
    const keywordsEl = document.getElementById('detected-keywords');

    if (previewEl) {
        // Highlight detected keywords in the text
        let highlightedText = text;
        for (const keyword of validation.keywords) {
            const regex = new RegExp(`(${keyword})`, 'gi');
            highlightedText = highlightedText.replace(regex, '<mark>$1</mark>');
        }
        previewEl.innerHTML = highlightedText || 'No text detected';
    }

    if (confidenceEl) {
        confidenceEl.textContent = `${validation.confidence}%`;
        confidenceEl.className = `confidence-badge ${validation.confidence >= 60 ? 'high' : validation.confidence >= 30 ? 'medium' : 'low'}`;
    }

    if (keywordsEl) {
        keywordsEl.innerHTML = validation.keywords.length > 0
            ? validation.keywords.map(k => `<span class="keyword-tag">${k}</span>`).join('')
            : '<span class="no-keywords">No subscription keywords detected</span>';
    }
}

function detectServiceName(text) {
    // Check against known service patterns
    for (const service of servicePatterns) {
        if (service.pattern.test(text)) {
            return service.name;
        }
    }

    // Try to extract any capitalized brand-like words
    const brandMatch = text.match(/([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)/);
    if (brandMatch) {
        return brandMatch[1];
    }

    return 'Unknown Service';
}

function detectTrialDuration(text) {
    for (const pattern of durationPatterns) {
        const match = text.match(pattern.pattern);
        if (match) {
            const value = pattern.value || parseInt(match[1]) || 1;
            return { value, unit: pattern.unit };
        }
    }

    // Default to 7 days if no duration found
    return { value: 7, unit: 'days' };
}

function calculateReminderDate(trialInfo) {
    const today = new Date();
    let daysToAdd = 0;

    switch (trialInfo.unit) {
        case 'days':
            daysToAdd = trialInfo.value - 1; // Remind 1 day before
            break;
        case 'weeks':
            daysToAdd = (trialInfo.value * 7) - 1;
            break;
        case 'months':
            daysToAdd = (trialInfo.value * 30) - 1;
            break;
    }

    // Ensure at least 1 day reminder
    daysToAdd = Math.max(daysToAdd, 1);

    today.setDate(today.getDate() + daysToAdd);
    return today;
}

// Calendar Integration
function getEventDetails() {
    const serviceName = serviceNameInput.value || 'Subscription';
    const date = new Date(reminderDateInput.value);
    const time = reminderTimeInput.value || '09:00';

    // Combine date and time
    const [hours, minutes] = time.split(':');
    date.setHours(parseInt(hours), parseInt(minutes), 0, 0);

    // End time (1 hour later)
    const endDate = new Date(date);
    endDate.setHours(endDate.getHours() + 1);

    return {
        title: `🚨 Cancel ${serviceName} - Trial Ending!`,
        description: `Your ${serviceName} free trial is about to end. Cancel now to avoid charges!\n\nCreated by Ghost Subscription Hunter 👻`,
        start: date,
        end: endDate,
        serviceName
    };
}

function formatGoogleDate(date) {
    return date.toISOString().replace(/-|:|\.\d{3}/g, '');
}

function addToGoogleCalendar() {
    const event = getEventDetails();

    const params = new URLSearchParams({
        action: 'TEMPLATE',
        text: event.title,
        details: event.description,
        dates: `${formatGoogleDate(event.start)}/${formatGoogleDate(event.end)}`,
        ctz: Intl.DateTimeFormat().resolvedOptions().timeZone
    });

    window.open(`https://calendar.google.com/calendar/render?${params.toString()}`, '_blank');
}



function downloadICS() {
    const event = getEventDetails();

    const formatICSDate = (date) => {
        return date.toISOString().replace(/-|:|\.\d{3}/g, '').slice(0, -1);
    };

    const icsContent = `BEGIN:VCALENDAR
VERSION:2.0
PRODID:-//Ghost Subscription Hunter//EN
CALSCALE:GREGORIAN
METHOD:PUBLISH
BEGIN:VEVENT
DTSTART:${formatICSDate(event.start)}
DTEND:${formatICSDate(event.end)}
SUMMARY:${event.title}
DESCRIPTION:${event.description.replace(/\n/g, '\\n')}
STATUS:CONFIRMED
SEQUENCE:0
BEGIN:VALARM
TRIGGER:-PT1H
ACTION:DISPLAY
DESCRIPTION:${event.title}
END:VALARM
BEGIN:VALARM
TRIGGER:-P1D
ACTION:DISPLAY
DESCRIPTION:${event.title} - Tomorrow!
END:VALARM
END:VEVENT
END:VCALENDAR`;

    const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);

    const link = document.createElement('a');
    link.href = url;
    link.download = `cancel-${event.serviceName.toLowerCase().replace(/\s+/g, '-')}.ics`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    URL.revokeObjectURL(url);
}

// Reset
function resetAll() {
    // Reset form
    serviceNameInput.value = '';
    trialDurationInput.value = '';
    setDefaultDate();

    // Reset file
    resetUpload();

    // Show hero, hide results
    resultsSection.classList.add('hidden');
    heroSection.classList.remove('hidden');

    // Scroll to top
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

// Initialize on DOM ready
document.addEventListener('DOMContentLoaded', init);
