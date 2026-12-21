# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

This is a **personal portfolio and blog website** hosted on GitHub Pages at bunchhieng.com. It's a static site using vanilla JavaScript with no build process required.

- `index.html` is the homepage: a single dark page with an interactive particle hero (canvas), a bento grid of projects, an about section, a contact section and a ⌘K command menu. Its CSS is inline in the `<head>` and its JavaScript is `scripts/site.js` (no Tailwind, no framework).
- `browser.html` is the previous site, kept as an easter egg: the Chrome browser simulator described below. It still uses `scripts/index-app.js` and `styles/index-tailwind.generated.css`, and is marked `noindex`.

## Technology Stack

- **Frontend**: Vanilla JavaScript (no frameworks)
- **Styling**: Tailwind CSS (via CDN)
- **Blog**: Markdown files rendered client-side with marked.js
- **Deployment**: GitHub Pages
- **No build tools**: All dependencies loaded from CDN

## Development Workflow

### Running Locally

Since this is a static site with no build process:

1. **No local server needed**: Simply open `index.html` (or any HTML file) directly in a new Chrome browser window.

2. **Open in browser**: Right-click the file and select "Open with" > "Google Chrome", or drag the file into a Chrome window.

3. **No build step required**: Changes to HTML/CSS/JS are immediately visible on page refresh.

### Deployment

Deployment happens automatically via GitHub Pages when pushing to the `main` branch. No manual deployment steps needed.

## Code Architecture

### Homepage (`index.html` + `scripts/site.js`)

- **Particle hero**: `site.js` draws the word "Bun" into an offscreen canvas, samples its pixels into particles, and springs them home while the pointer pushes them away. It pauses when the hero is off screen or the tab is hidden, and draws a still frame under `prefers-reduced-motion`.
- **Solar system**: `scripts/solar.js` is loaded after first paint and draws the eight planets, the Moon, Saturn's rings and a starfield around the word, with "Bun" as the Sun. Planet surfaces are painted procedurally (no image files) in a Web Worker, and planets start at their real positions for today's date. `site.js` calls `drawBack` before the particles and `drawFront` after them.
- **Scroll-lit statement**: words in `#lit` light up as you scroll; text wrapped in `*asterisks*` gets the gradient.
- **Cards**: `.card` elements get a cursor spotlight through the `--mx`/`--my` CSS variables.
- **Command menu**: ⌘K, Ctrl K or `/` opens it; items are the `items` array in `site.js`.
- To add a project, copy an existing `.card` (bento grid) or `.row` (archive list) in `index.html`.
- `og-image.png` is the social preview image (1200×630).

### Browser edition (`browser.html`)

The old portfolio uses a **Chrome browser simulator** as its primary UI metaphor. Key architectural components:

#### ChromeBrowserSimulator Class
The main class that orchestrates all browser simulation features:
- **Navigation system**: Back/forward buttons, URL bar, browsing history
- **Tab management**: Multiple tabs with content switching
- **Downloads manager**: Simulated download tracking with localStorage persistence
- **Bookmarks system**: Add/remove/organize bookmarks
- **Extension system**: Display and manage simulated Chrome extensions
- **Developer Tools**: Built-in DevTools panel with DOM inspector

#### DevTools Panel Architecture
Located in `browser.html` and `scripts/index-app.js`, features:
- **DOM tree viewer**: Recursive rendering of element hierarchy
- **Element inspector**: Click-to-select elements on the page
- **Property inspector**: Display dimensions, styles, and attributes
- **Filter system**: Search/filter elements in the tree
- **Resizable panel**: Drag splitter to adjust panel size

#### State Management
- Uses **class properties** for state (no external state management)
- **localStorage** for persistence: history, downloads, bookmarks, extensions
- Event-driven updates with **addEventListener** patterns

#### Responsive Design
- **Desktop view**: Fixed chrome window (85vw × 90vh) with full browser simulation
- **Mobile view**: Full-screen mobile browser UI with touch-optimized controls
- Separate CSS classes: `chrome-window` (desktop) vs `chrome-mobile-window` (mobile)

### Blog System (`blog.html`)

Simple markdown-based blog with client-side rendering:

#### Architecture
- **Blog metadata** stored in JavaScript array at top of `blog.html`
- **Markdown files** in `/blog/posts/` directory
- **Client-side rendering** using marked.js library
- **Two view states**: List view (all posts) and single post view

#### Adding New Blog Posts

1. Create markdown file: `/blog/posts/my-new-post.md`
2. Add metadata to `blogPosts` array in `blog.html`:
   ```javascript
   {
     slug: 'my-new-post',
     title: 'My New Post',
     date: '2026-01-20',
     excerpt: 'Brief description',
     tags: ['tag1', 'tag2']
   }
   ```

## Key Implementation Patterns

### 1. Client-Side Only Architecture
- All logic runs in the browser
- No server-side processing
- Markdown files fetched via `fetch()` API
- CDN dependencies (no npm packages)

### 2. localStorage Persistence Pattern
```javascript
// Save data
localStorage.setItem('key', JSON.stringify(data));

// Load data
const data = JSON.parse(localStorage.getItem('key') || '[]');
```

Used for: browsing history, downloads, bookmarks, extensions, DevTools state

### 3. DOM Manipulation Pattern
Direct DOM manipulation with vanilla JS:
```javascript
const element = document.querySelector('.selector');
element.innerHTML = '...';
element.addEventListener('click', handler);
```

### 4. Mobile-First Responsive
Media queries and separate UI components for mobile:
- Desktop: Full browser chrome with tabs, URL bar, etc.
- Mobile: Simplified mobile browser UI with bottom navigation
- Viewport-based sizing (vw/vh units)

## File Organization

```
/
├── index.html              # Homepage (inline CSS, content)
├── scripts/site.js         # Homepage interactions (particles, menu, reveals)
├── scripts/solar.js        # Solar system around the hero word (lazy-loaded)
├── og-image.png            # Social preview image
├── browser.html            # Old Chrome-simulator site (easter egg, noindex)
│                          # Uses scripts/index-app.js (ChromeBrowserSimulator)
│
├── blog.html              # Blog system (315 lines)
│                          # Handles markdown loading and rendering
│
├── blog/
│   ├── README.md          # Blog system documentation
│   └── posts/
│       └── *.md           # Individual blog post markdown files
│
├── CLAUDE.md              # This file
└── README.md              # Project summary
```

## Important Notes

### No Build Process
- Don't suggest adding webpack, Vite, or other bundlers
- Don't suggest npm packages (everything is CDN-based)
- Changes are immediately testable by refreshing the browser

### GitHub Pages Constraints
- Static files only
- No server-side processing
- No Node.js runtime
- All dependencies must be CDN-loaded or inline

### Code Style
- **Vanilla JavaScript**: No JSX, no TypeScript
- **Inline styles and scripts**: All code embedded in HTML files
- **Class-based architecture**: Use ES6 classes for major features
- **Template literals**: Use backticks for HTML string building
- **Dark theme**: Maintain consistent Chrome Material Design colors

### Testing Changes
When modifying the Chrome simulator or blog system:
1. Test on desktop viewport (large screen)
2. Test on mobile viewport (small screen)
3. Verify localStorage persistence across page reloads
4. Check browser console for JavaScript errors

### Analytics and Monetization
- Google Analytics (GA-4) is integrated - don't remove tracking code
- Google AdSense is integrated - preserve ad unit divs
- SEO structured data (JSON-LD) present - maintain for search visibility
