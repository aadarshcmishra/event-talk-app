import os
import json
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime
from flask import Flask, jsonify, render_template, request
from bs4 import BeautifulSoup

app = Flask(__name__)

FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"
CACHE_FILE = "release_notes_cache.json"

def fetch_and_parse_feed():
    """Fetches the RSS feed and parses it into structured days and sub-items."""
    try:
        req = urllib.request.Request(
            FEED_URL, 
            headers={'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'}
        )
        with urllib.request.urlopen(req, timeout=15) as response:
            xml_data = response.read()
            
        root = ET.fromstring(xml_data)
        ns = {'atom': 'http://www.w3.org/2005/Atom'}
        
        parsed_entries = []
        
        for entry in root.findall('atom:entry', ns):
            entry_title = entry.find('atom:title', ns)
            entry_title = entry_title.text if entry_title is not None else ""
            
            entry_id = entry.find('atom:id', ns)
            entry_id = entry_id.text if entry_id is not None else ""
            
            entry_updated = entry.find('atom:updated', ns)
            entry_updated = entry_updated.text if entry_updated is not None else ""
            
            # Extract alternate link
            link_href = ""
            for link in entry.findall('atom:link', ns):
                if link.attrib.get('rel') == 'alternate':
                    link_href = link.attrib.get('href', '')
                    break
            if not link_href:
                link_href = f"https://docs.cloud.google.com/bigquery/docs/release-notes#{entry_title.replace(' ', '_')}"
            
            content_elem = entry.find('atom:content', ns)
            content_html = content_elem.text if content_elem is not None else ""
            
            # Parse individual items in the content
            items = []
            if content_html:
                soup = BeautifulSoup(content_html, 'html.parser')
                current_type = "Update"
                current_elements = []
                
                # Iterate top-level nodes in the BeautifulSoup tree
                for child in soup.contents:
                    if child.name == 'h3':
                        # If we have collected elements, create the item first
                        if current_elements:
                            items.append(create_update_item(current_type, current_elements, entry_id, len(items)))
                            current_elements = []
                        current_type = child.get_text().strip()
                    elif child.name is not None:
                        current_elements.append(child)
                
                # Flush remaining elements
                if current_elements:
                    items.append(create_update_item(current_type, current_elements, entry_id, len(items)))
            
            parsed_entries.append({
                'id': entry_id,
                'date': entry_title,  # Standard title is date, e.g., "June 25, 2026"
                'updated_raw': entry_updated,
                'permalink': link_href,
                'items': items
            })
            
        # Save cache
        cache_data = {
            'last_updated': datetime.now().isoformat(),
            'entries': parsed_entries
        }
        with open(CACHE_FILE, 'w', encoding='utf-8') as f:
            json.dump(cache_data, f, ensure_ascii=False, indent=2)
            
        return cache_data
        
    except Exception as e:
        print(f"Error parsing feed: {e}")
        return None

def create_update_item(item_type, elements, entry_id, index):
    """Formats list of BS4 elements into a clean HTML and plain text representation."""
    html_content = "".join(str(el) for el in elements)
    temp_soup = BeautifulSoup(html_content, 'html.parser')
    text_content = temp_soup.get_text().strip()
    # clean up duplicate newlines/whitespaces in text
    text_content = " ".join(text_content.split())
    
    return {
        'id': f"{entry_id}_item_{index}",
        'type': item_type,  # e.g., "Feature", "Change", "Deprecation"
        'html': html_content,
        'text': text_content
    }

def get_cached_notes():
    """Loads notes from the local cache if available."""
    if os.path.exists(CACHE_FILE):
        try:
            with open(CACHE_FILE, 'r', encoding='utf-8') as f:
                return json.load(f)
        except Exception as e:
            print(f"Error reading cache: {e}")
    return None

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/notes')
def get_notes():
    """Returns the cached release notes, or triggers a fetch if cache doesn't exist."""
    data = get_cached_notes()
    if not data:
        data = fetch_and_parse_feed()
        if not data:
            return jsonify({'error': 'Failed to load release notes feed.'}), 500
    return jsonify(data)

@app.route('/api/refresh', methods=['POST'])
def refresh_notes():
    """Triggers a force refresh from the live Atom feed."""
    data = fetch_and_parse_feed()
    if not data:
        # Try loading from cache as fallback
        data = get_cached_notes()
        if not data:
            return jsonify({'error': 'Failed to refresh release notes from the server.'}), 500
        return jsonify({'warning': 'Failed to fetch live feed. Using cached data.', 'data': data})
    return jsonify({'success': True, 'data': data})

if __name__ == '__main__':
    app.run(debug=True, host='127.0.0.1', port=5000)
