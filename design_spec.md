# CloakIt — Design & UX Specification

## 1. Overview & Brand Identity

**CloakIt** is a privacy-first web application designed to help users protect their visual identity and personal data online. It strips sensitive file metadata (EXIF data such as GPS location, camera model, date/time) and applies subtle, pixel-level adversarial cloaking to protect facial data from automated recognition, web scraping, and AI model training.

### Design Philosophy
* **Minimalist & Clean:** Generous white space, muted color tones, subtle borders, and reduced visual clutter.
* **Trustworthy & Professional:** Clear visual hierarchy, soft contrast, highly legible typography, and intuitive state indicators.
* **Streamlined Experience:** Direct workflows with minimal steps between file upload, setting configuration, processing, and output download.

---

## 2. Color Palette & Typography

### Color System

| Token Name | Hex Code | Usage / Purpose |
| :--- | :--- | :--- |
| **Primary Action Green** | `#15757B` | Primary buttons (`Begin`, `Download`), active navigation tabs, brand accents |
| **Dark Slate Text** | `#15757B` | Page titles, major headings, key labels, logo mark |
| **Muted Gray Text** | `#80A4A6` | Secondary body text, subheadings, helper text, metadata labels |
| **Canvas Background** | `#FFFFFF` | Base page background (clean white) |
| **Card / Container Fill** | `#F3F4F6` | Structural containers, drop zones, modal surfaces, thumbnail cards |
| **Action Neutral** | `#80A4A6` | Muted icon states (trashcan icon); transitions to `#15757B` on hover |

### Typography
* **Font Family:** Sans-Serif system/modern font stack (`Inter`, `Plus Jakarta Sans`, or `SF Pro Display/Text`).
* **Scale:**
  * **Logo Title:** 28px / Bold / `#15757B`
  * **Heading 1 (Page Title):** 24px / Semi-Bold / `#15757B`
  * **Heading 2 (Section Title):** 18px / Semi-Bold / `#15757B`
  * **Body Text:** 14px / Regular / `#80A4A6` (or `#15757B` for primary copy)
  * **Caption / Meta:** 12px / Medium / `#80A4A6`

### Iconography
* Line-art icons with a consistent 1.5px stroke width.
* Muted styling (`#80A4A6`) with interactive hover states (`#15757B`).
* **Photo Dismiss Action:** Trashcan outline icon (replacing bright red `X` marks for a cleaner, non-jarring appearance).

---

## 3. Desktop Design Specification

### A. Navigation & Hero Section
* **Header Bar:**
  * Top-left: Minimalist 'C' crest logo alongside "CloakIt" typography (`#15757B`).
* **Mode Navigation Control:**
  * Centered segmented tab control with three distinct operational modes:
    1. **Metadata Remover** (Strips EXIF data only)
    2. **Image Cloaker** (Applies facial protection only)
    3. **Remove & Cloak** (Combined execution)
* **Tagline & Narrative:**
  > *"Cloak with pride, post with confidence!"*
  * Brief contextual text introducing how metadata stripping and image cloaking defend personal privacy.

### B. Upload & Configuration Area
* **Drop Zone Container:**
  * `#F3F4F6` background fill with a soft 1px dashed border (`#80A4A6`).
  * Centered folder/upload line icon and clear instructions ("Drag & drop files here, or click to browse").
* **Cloaking Intensity Selector:**
  * Dynamically appears when **Image Cloaker** or **Remove & Cloak** mode is active.
  * Rendered as a clean segmented pill toggle or group:
    * **Low:** Subtle pixel adjustments; maximum visual fidelity.
    * **Mid (Default):** Balanced facial obfuscation and visual quality.
    * **High:** Maximum protection against advanced AI scraping models.
* **Primary CTA:**
  * Solid `#15757B` pill button labeled **Begin** with bold white text.

### C. File Grid & Processing State
* **Thumbnail Grid:** 3-column layout displaying uploaded image cards.
* **Thumbnail Cards:**
  * Light container (`#F3F4F6`) with rounded corners (12px radius).
  * Preview image centered within card.
  * Top-right corner: Minimalist **Trashcan Icon** (`#80A4A6`) to remove individual images from the queue prior to processing.
* **Progress Bar:**
  * Smooth progress bar styled in `#15757B` over a `#F3F4F6` track.
  * Status text: *"Processing... Time Left: 21s"* rendered in `#80A4A6`.
* **Completion State:**
  * Green indicator badge and header: *"Complete!"*
  * Primary button transitions to **Download All** (`#15757B`). Individual download options appear on each card.

---

## 4. Error Popup Specification

Designed to handle error states (e.g., unsupported file types, file size limits exceeded, or processing failures) cleanly without interrupting the overall user experience.

```
+-------------------------------------------------------+
|  [!] File Format Not Supported              [ Trash ] |
|                                                       |
|  "example_video.mp4" cannot be processed. Please      |
|  upload PNG or JPEG images.                           |
|                                                       |
|                     [ Dismiss ]                       |
+-------------------------------------------------------+
```

### Visual & Structural Design
* **Backdrop:** Semi-transparent overlay (`#15757B` at 20% opacity) with subtle background blur.
* **Modal Container:** `#F3F4F6` solid fill, 16px corner radius, subtle 1px border (`#80A4A6`).
* **Header:**
  * Warning icon (outline circle with exclamation point) in `#15757B`.
  * Modal Title in `#15757B` (18px, Semi-Bold).
* **Body Content:**
  * Clear explanation of the error in `#80A4A6` (14px).
  * Specific filename reference in monospace or bold text for clarity.
* **Actions:**
  * **Primary Action:** Solid `#15757B` button labeled **Dismiss** or **Try Again**.
  * **Close Control:** Top-right trashcan icon or simple `×` mark in `#80A4A6`.

---

## 5. Mobile Design Specification

Mobile views optimize space using single-column flow and touch-friendly controls while maintaining full functional parity with the desktop application.

```
+-----------------------+
|  [C] CloakIt       =  |
+-----------------------+
|  [ Remove & Cloak v ] |
+-----------------------+
|                       |
|   +---------------+   |
|   | Drag & Drop   |   |
|   +---------------+   |
|                       |
|   Intensity:          |
|   [ Low | Mid | High ]|
|                       |
|      [  Begin  ]      |
|                       |
|   Selected (3):       |
|   +---------------+   |
|   | [Img] [Trash] |   |
|   +---------------+   |
+-----------------------+
```

### Mobile Component Adaptations

* **Header & Menu:**
  * Compact top navigation bar on `#FFFFFF` canvas.
  * Brand mark on the left; minimalist hamburger menu icon on the right for extra navigation options.
* **Mode Selector:**
  * Converts from desktop tabs to a full-width compact segmented control or dropdown menu.
* **Touch-Optimized Drop Zone:**
  * Compact square drop container (`#F3F4F6`) optimized for tapping to trigger mobile native photo pickers.
* **Mobile Intensity Selector:**
  * Compact horizontal pill bar (**Low | Mid | High**) spanning the screen width.
* **Thumbnail Queue List:**
  * Single-column stacked row layout:
    * Small thumbnail preview (48x48px).
    * File name and state badge (*Queued / Processing / Ready*).
    * Quick-tap **Trashcan Icon** aligned to the right edge.
* **Sticky Action Bar:**
  * Fixed bottom sheet/bar displaying current progress or a full-width **Download All** button upon completion.
* **Mobile Error Sheet:**
  * Errors present as a bottom slide-up modal sheet (`#F3F4F6` background) with full-width primary buttons for easy one-handed operation.
