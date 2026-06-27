// BigQuery Release Radar Frontend Application

// State variables
let releaseNotesData = [];
let filteredNotesData = [];
let currentFilter = 'all';
let currentSearchQuery = '';
let activeTweetData = null;

// DOM Elements
const notesContainer = document.getElementById('notes-container');
const refreshBtn = document.getElementById('refresh-btn');
const refreshIcon = document.getElementById('refresh-icon');
const searchInput = document.getElementById('search-input');
const clearSearchBtn = document.getElementById('clear-search-btn');
const filterChips = document.querySelectorAll('.filter-chip');
const lastUpdatedText = document.querySelector('#last-updated-container span');
const statusMessage = document.getElementById('status-message');
const statusText = document.getElementById('status-text');
const emptyState = document.getElementById('empty-state');
const resetFiltersBtn = document.getElementById('reset-filters-btn');

// Modal Elements
const tweetModal = document.getElementById('tweet-modal');
const closeModalBtn = document.getElementById('close-modal-btn');
const cancelTweetBtn = document.getElementById('cancel-tweet-btn');
const tweetTextarea = document.getElementById('tweet-textarea');
const tweetPreviewText = document.getElementById('tweet-preview-text');
const charCountSpan = document.getElementById('char-count');
const progressCircle = document.getElementById('progress-circle');
const autoShortenBtn = document.getElementById('auto-shorten-btn');
const publishTweetBtn = document.getElementById('publish-tweet-btn');
const tweetTypeBadge = document.getElementById('tweet-type-badge');
const tweetDateSpan = document.getElementById('tweet-date');
const tagButtons = document.querySelectorAll('.tag-btn');

// Toast Elements
const toast = document.getElementById('toast');
const toastMessage = document.getElementById('toast-message');
const toastIcon = document.getElementById('toast-icon');

// Initialize Application
document.addEventListener('DOMContentLoaded', () => {
    fetchReleaseNotes();
    setupEventListeners();
});

// Setup event listeners
function setupEventListeners() {
    // Refresh button
    refreshBtn.addEventListener('click', forceRefreshNotes);
    
    // Search input
    searchInput.addEventListener('input', handleSearchInput);
    clearSearchBtn.addEventListener('click', clearSearch);
    
    // Filters
    filterChips.forEach(chip => {
        chip.addEventListener('click', () => {
            filterChips.forEach(c => c.classList.remove('active'));
            chip.classList.add('active');
            currentFilter = chip.getAttribute('data-filter');
            applyFiltersAndSearch();
        });
    });
    
    // Reset filters empty state button
    resetFiltersBtn.addEventListener('click', resetSearchAndFilters);
    
    // Modal events
    closeModalBtn.addEventListener('click', closeComposerModal);
    cancelTweetBtn.addEventListener('click', closeComposerModal);
    tweetModal.addEventListener('click', (e) => {
        if (e.target === tweetModal) closeComposerModal();
    });
    
    // Textarea input
    tweetTextarea.addEventListener('input', updateTweetComposerUI);
    
    // Tag helpers
    tagButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            const tag = btn.getAttribute('data-tag');
            insertTag(tag);
        });
    });
    
    // Auto shorten button
    autoShortenBtn.addEventListener('click', autoShortenTweetText);
    
    // Publish tweet
    publishTweetBtn.addEventListener('click', publishTweet);
}

// Fetch release notes from Backend API
async function fetchReleaseNotes() {
    showStatus('Loading release notes...');
    try {
        const response = await fetch('/api/notes');
        if (!response.ok) throw new Error('Network response was not ok');
        
        const data = await response.json();
        releaseNotesData = data.entries || [];
        updateLastUpdatedTime(data.last_updated);
        
        applyFiltersAndSearch();
        updateFilterCounts();
        hideStatus();
    } catch (error) {
        console.error('Error fetching release notes:', error);
        showStatus('Failed to load release notes from server.', true);
        showToast('Error loading release notes feed.', 'error');
    }
}

// Force Refresh feed from live source
async function forceRefreshNotes() {
    if (refreshIcon.classList.contains('spin')) return;
    
    refreshIcon.classList.add('spin');
    refreshBtn.disabled = true;
    showStatus('Fetching live feed from Google Cloud...');
    
    try {
        const response = await fetch('/api/refresh', { method: 'POST' });
        const result = await response.json();
        
        if (!response.ok) throw new Error(result.error || 'Failed to refresh');
        
        if (result.warning) {
            showToast(result.warning, 'error');
        } else {
            showToast('Release notes synced successfully!', 'success');
        }
        
        const data = result.data;
        releaseNotesData = data.entries || [];
        updateLastUpdatedTime(data.last_updated);
        
        applyFiltersAndSearch();
        updateFilterCounts();
    } catch (error) {
        console.error('Error refreshing release notes:', error);
        showToast(error.message || 'Error syncing live feed.', 'error');
    } finally {
        refreshIcon.classList.remove('spin');
        refreshBtn.disabled = false;
        hideStatus();
    }
}

// Update Last Updated Timestamp
function updateLastUpdatedTime(isoString) {
    if (!isoString) {
        lastUpdatedText.textContent = 'Never synced';
        return;
    }
    const date = new Date(isoString);
    lastUpdatedText.textContent = `Sync: ${date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
}

// UI Status controls
function showStatus(message, isError = false) {
    statusMessage.style.display = 'flex';
    statusText.textContent = message;
    
    const spinner = statusMessage.querySelector('.spinner');
    if (isError) {
        spinner.style.display = 'none';
        statusMessage.style.border = '1px solid rgba(255, 23, 68, 0.2)';
    } else {
        spinner.style.display = 'block';
        statusMessage.style.border = '1px solid var(--border-color)';
    }
    notesContainer.style.opacity = '0.3';
}

function hideStatus() {
    statusMessage.style.display = 'none';
    notesContainer.style.opacity = '1';
}

// Calculate Filter Badges count
function updateFilterCounts() {
    let allCount = 0;
    let featureCount = 0;
    let changeCount = 0;
    let deprecationCount = 0;
    let otherCount = 0;
    
    releaseNotesData.forEach(entry => {
        entry.items.forEach(item => {
            allCount++;
            const type = item.type.toLowerCase();
            if (type === 'feature') featureCount++;
            else if (type === 'change') changeCount++;
            else if (type === 'deprecation') deprecationCount++;
            else otherCount++;
        });
    });
    
    document.getElementById('badge-all').textContent = allCount;
    document.getElementById('badge-feature').textContent = featureCount;
    document.getElementById('badge-change').textContent = changeCount;
    document.getElementById('badge-deprecation').textContent = deprecationCount;
    document.getElementById('badge-other').textContent = otherCount;
}

// Handle Search input
function handleSearchInput(e) {
    currentSearchQuery = e.target.value.toLowerCase().trim();
    if (currentSearchQuery) {
        clearSearchBtn.style.display = 'block';
    } else {
        clearSearchBtn.style.display = 'none';
    }
    applyFiltersAndSearch();
}

function clearSearch() {
    searchInput.value = '';
    currentSearchQuery = '';
    clearSearchBtn.style.display = 'none';
    applyFiltersAndSearch();
}

function resetSearchAndFilters() {
    clearSearch();
    filterChips[0].click(); // Activate 'all'
}

// Apply current Filters and Search query to raw dataset
function applyFiltersAndSearch() {
    filteredNotesData = [];
    
    releaseNotesData.forEach(entry => {
        // Filter sub-items of the day
        const matchedItems = entry.items.filter(item => {
            // Category filter check
            let matchesCategory = true;
            if (currentFilter !== 'all') {
                if (currentFilter === 'Other') {
                    matchesCategory = !['feature', 'change', 'deprecation'].includes(item.type.toLowerCase());
                } else {
                    matchesCategory = item.type.toLowerCase() === currentFilter.toLowerCase();
                }
            }
            
            // Search text check
            let matchesSearch = true;
            if (currentSearchQuery) {
                const textMatch = item.text.toLowerCase().includes(currentSearchQuery);
                const typeMatch = item.type.toLowerCase().includes(currentSearchQuery);
                const dateMatch = entry.date.toLowerCase().includes(currentSearchQuery);
                matchesSearch = textMatch || typeMatch || dateMatch;
            }
            
            return matchesCategory && matchesSearch;
        });
        
        // If the day contains matching items, add to filtered list
        if (matchedItems.length > 0) {
            filteredNotesData.push({
                ...entry,
                items: matchedItems
            });
        }
    });
    
    renderNotesTimeline();
}

// Render the parsed and filtered release notes timeline
function renderNotesTimeline() {
    notesContainer.innerHTML = '';
    
    if (filteredNotesData.length === 0) {
        emptyState.style.display = 'flex';
        return;
    }
    emptyState.style.display = 'none';
    
    filteredNotesData.forEach(entry => {
        const dayElement = document.createElement('div');
        dayElement.className = 'timeline-day';
        
        // Formulate day header
        const relativeDate = getRelativeDateLabel(entry.date);
        dayElement.innerHTML = `
            <div class="day-header">
                <div class="timeline-dot"></div>
                <h2>
                    <span>${entry.date}</span>
                    <span class="day-date-tag">${relativeDate}</span>
                </h2>
            </div>
        `;
        
        // Append items of this day
        entry.items.forEach(item => {
            const card = document.createElement('article');
            card.className = 'update-card card-glass';
            card.setAttribute('data-type', getNormalizedType(item.type));
            
            // Generate icon based on type
            const typeIcon = getTypeIcon(item.type);
            
            card.innerHTML = `
                <div class="card-header">
                    <span class="badge-type">
                        <i class="${typeIcon}"></i> ${item.type}
                    </span>
                    <div class="card-links">
                        <a href="${entry.permalink}" target="_blank" class="permalink-icon" title="View official Google documentation">
                            <i class="fa-solid fa-arrow-up-right-from-square"></i>
                        </a>
                    </div>
                </div>
                <div class="card-body">
                    ${item.html}
                </div>
                <div class="card-footer">
                    <button class="btn btn-secondary btn-sm copy-text-btn" data-text="${encodeURIComponent(item.text)}" title="Copy release notes text">
                        <i class="fa-regular fa-copy"></i> Copy Text
                    </button>
                    <button class="btn btn-twitter btn-sm tweet-btn" data-item-id="${item.id}" title="Compose X tweet about this update">
                        <i class="fa-brands fa-x-twitter"></i> Tweet
                    </button>
                </div>
            `;
            
            // Add click listeners inside card
            card.querySelector('.copy-text-btn').addEventListener('click', (e) => {
                const rawText = decodeURIComponent(e.currentTarget.getAttribute('data-text'));
                copyToClipboard(rawText);
            });
            
            card.querySelector('.tweet-btn').addEventListener('click', () => {
                openComposerModal(entry, item);
            });
            
            dayElement.appendChild(card);
        });
        
        notesContainer.appendChild(dayElement);
    });
}

// Helpers for timeline metadata
function getNormalizedType(type) {
    const t = type.toLowerCase();
    if (['feature', 'change', 'deprecation'].includes(t)) return type;
    return 'Other';
}

function getTypeIcon(type) {
    const t = type.toLowerCase();
    switch (t) {
        case 'feature': return 'fa-solid fa-rocket';
        case 'change': return 'fa-solid fa-triangle-exclamation';
        case 'deprecation': return 'fa-solid fa-ban';
        default: return 'fa-solid fa-circle-info';
    }
}

function getRelativeDateLabel(dateString) {
    try {
        const date = new Date(dateString);
        if (isNaN(date.getTime())) return '';
        
        const today = new Date();
        const diffTime = today - date;
        const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
        
        if (diffDays === 0) return 'Today';
        if (diffDays === 1) return 'Yesterday';
        if (diffDays < 7) return `${diffDays} days ago`;
        if (diffDays < 30) return `${Math.floor(diffDays / 7)} weeks ago`;
        return '';
    } catch (e) {
        return '';
    }
}

// Clipboard utilities
function copyToClipboard(text) {
    navigator.clipboard.writeText(text).then(() => {
        showToast('Text copied to clipboard!', 'success');
    }).catch(err => {
        console.error('Failed to copy text: ', err);
        showToast('Failed to copy text.', 'error');
    });
}

// Toast indicator utility
function showToast(message, type = 'success') {
    toastMessage.textContent = message;
    
    if (type === 'error') {
        toast.className = 'toast show error';
        toastIcon.className = 'fa-solid fa-circle-xmark';
    } else {
        toast.className = 'toast show';
        toastIcon.className = 'fa-solid fa-circle-check';
    }
    
    setTimeout(() => {
        toast.classList.remove('show');
    }, 3500);
}

// ==========================================
// TWEET COMPOSER SYSTEM
// ==========================================

function openComposerModal(entry, item) {
    activeTweetData = {
        entry: entry,
        item: item
    };
    
    // Set metadata badges
    tweetTypeBadge.textContent = item.type;
    tweetTypeBadge.className = `type-badge-preview`;
    
    // Adjust colors dynamically
    const norm = getNormalizedType(item.type);
    if (norm === 'Feature') tweetTypeBadge.style.background = 'var(--color-feature-bg)', tweetTypeBadge.style.color = 'var(--color-feature)';
    else if (norm === 'Change') tweetTypeBadge.style.background = 'var(--color-change-bg)', tweetTypeBadge.style.color = 'var(--color-change)';
    else if (norm === 'Deprecation') tweetTypeBadge.style.background = 'var(--color-deprecation-bg)', tweetTypeBadge.style.color = 'var(--color-deprecation)';
    else tweetTypeBadge.style.background = 'var(--color-other-bg)', tweetTypeBadge.style.color = 'var(--color-other)';
    
    tweetDateSpan.textContent = entry.date;
    
    // Generate initial tweet draft
    const draftText = draftTweetText(item.type, item.text, entry.permalink);
    tweetTextarea.value = draftText;
    
    updateTweetComposerUI();
    
    // Show modal
    tweetModal.classList.add('active');
    tweetModal.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
}

function closeComposerModal() {
    tweetModal.classList.remove('active');
    tweetModal.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
    activeTweetData = null;
}

// Draft tweet content
function draftTweetText(type, text, permalink) {
    const prefix = `📢 [BigQuery ${type}] `;
    const suffix = `\n\nRead more: ${permalink}\n#BigQuery #GCP`;
    return `${prefix}${text}${suffix}`;
}

// Update Composer Modal calculations
function updateTweetComposerUI() {
    const content = tweetTextarea.value;
    const charCount = content.length;
    
    // Update labels and preview
    charCountSpan.textContent = `${charCount} / 280`;
    tweetPreviewText.textContent = content;
    
    // Progress indicator calculation
    const progress = Math.min(charCount / 280, 1);
    const dashoffset = 75.39 - (progress * 75.39); // Circle perimeter is 75.39 (2 * PI * 12)
    progressCircle.style.strokeDashoffset = dashoffset;
    
    // Alert logic for count limits
    if (charCount > 280) {
        charCountSpan.style.color = 'var(--color-deprecation)';
        progressCircle.style.stroke = 'var(--color-deprecation)';
        publishTweetBtn.disabled = true;
        autoShortenBtn.style.display = 'inline-flex';
    } else {
        if (charCount >= 260) {
            charCountSpan.style.color = 'var(--color-change)';
            progressCircle.style.stroke = 'var(--color-change)';
        } else {
            charCountSpan.style.color = 'var(--text-muted)';
            progressCircle.style.stroke = 'var(--accent-cyan)';
        }
        publishTweetBtn.disabled = false;
        autoShortenBtn.style.display = 'none';
    }
}

// Insert tag helpers in textarea
function insertTag(tag) {
    const start = tweetTextarea.selectionStart;
    const end = tweetTextarea.selectionEnd;
    const text = tweetTextarea.value;
    
    // Check if tag already exists in the content
    if (text.includes(tag)) {
        showToast(`Tag ${tag} is already in the draft!`, 'error');
        return;
    }
    
    const newText = text.substring(0, start) + ' ' + tag + ' ' + text.substring(end);
    tweetTextarea.value = newText.replace(/\s+/g, ' ').trim();
    updateTweetComposerUI();
    tweetTextarea.focus();
}

// Automatic Shorten Utility (handles text limits by truncating original note)
function autoShortenTweetText() {
    if (!activeTweetData) return;
    
    const { item, entry } = activeTweetData;
    const type = item.type;
    const permalink = entry.permalink;
    
    const prefix = `📢 [BigQuery ${type}] `;
    const suffix = `\n\nRead more: ${permalink}\n#BigQuery #GCP`;
    
    // Calculate how many characters are left for the description
    const budget = 280 - prefix.length - suffix.length;
    
    if (budget <= 0) {
        showToast('Permalink or details are too long to tweet.', 'error');
        return;
    }
    
    // Truncate original description text
    const truncatedNote = item.text.substring(0, budget - 3) + '...';
    tweetTextarea.value = `${prefix}${truncatedNote}${suffix}`;
    
    updateTweetComposerUI();
    showToast('Tweet shortened to fit character limits!', 'success');
}

// Publish tweet to Twitter/X Web Intent link
function publishTweet() {
    const text = tweetTextarea.value;
    const charCount = text.length;
    
    if (charCount > 280) {
        showToast('Text exceeds the 280 character limit.', 'error');
        return;
    }
    
    const intentUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;
    window.open(intentUrl, '_blank', 'width=550,height=420,referrerpolicy=no-referrer');
    closeComposerModal();
    showToast('Opened X composition window!', 'success');
}
