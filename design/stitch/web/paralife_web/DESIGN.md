---
name: Paralife Web
colors:
  surface: '#fcf8ff'
  surface-dim: '#dbd6fa'
  surface-bright: '#fcf8ff'
  surface-container-lowest: '#ffffff'
  surface-container-low: '#f6f1ff'
  surface-container: '#f0ebff'
  surface-container-high: '#eae5ff'
  surface-container-highest: '#e4dfff'
  on-surface: '#1a1833'
  on-surface-variant: '#46464e'
  inverse-surface: '#2f2d49'
  inverse-on-surface: '#f3eeff'
  outline: '#77767f'
  outline-variant: '#c7c5d0'
  surface-tint: '#565b89'
  primary: '#565b89'
  on-primary: '#ffffff'
  primary-container: '#a7abde'
  on-primary-container: '#3a3e6a'
  inverse-primary: '#bfc3f7'
  secondary: '#575d79'
  on-secondary: '#ffffff'
  secondary-container: '#d8deff'
  on-secondary-container: '#5b617d'
  tertiary: '#655b6d'
  on-tertiary: '#ffffff'
  tertiary-container: '#b7aabf'
  on-tertiary-container: '#483e50'
  error: '#ba1a1a'
  on-error: '#ffffff'
  error-container: '#ffdad6'
  on-error-container: '#93000a'
  primary-fixed: '#dfe0ff'
  primary-fixed-dim: '#bfc3f7'
  on-primary-fixed: '#121741'
  on-primary-fixed-variant: '#3f436f'
  secondary-fixed: '#dce1ff'
  secondary-fixed-dim: '#bfc5e5'
  on-secondary-fixed: '#141a32'
  on-secondary-fixed-variant: '#3f4660'
  tertiary-fixed: '#ecdef4'
  tertiary-fixed-dim: '#cfc2d7'
  on-tertiary-fixed: '#201828'
  on-tertiary-fixed-variant: '#4c4355'
  background: '#fcf8ff'
  on-background: '#1a1833'
  surface-variant: '#e4dfff'
typography:
  display-lg:
    fontFamily: Inter
    fontSize: 40px
    fontWeight: '600'
    lineHeight: 48px
    letterSpacing: -0.02em
  headline-lg:
    fontFamily: Inter
    fontSize: 28px
    fontWeight: '600'
    lineHeight: 36px
    letterSpacing: -0.01em
  headline-md:
    fontFamily: Inter
    fontSize: 20px
    fontWeight: '500'
    lineHeight: 28px
  body-lg:
    fontFamily: Inter
    fontSize: 16px
    fontWeight: '400'
    lineHeight: 24px
  body-md:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: '400'
    lineHeight: 20px
  label-md:
    fontFamily: Inter
    fontSize: 12px
    fontWeight: '500'
    lineHeight: 16px
    letterSpacing: 0.02em
  label-sm:
    fontFamily: Inter
    fontSize: 11px
    fontWeight: '600'
    lineHeight: 14px
rounded:
  sm: 0.25rem
  DEFAULT: 0.5rem
  md: 0.75rem
  lg: 1rem
  xl: 1.5rem
  full: 9999px
spacing:
  unit: 8px
  xs: 4px
  sm: 8px
  md: 16px
  lg: 24px
  xl: 32px
  gutter: 20px
  margin-page: 40px
---

## Brand & Style

The design system is a personal sanctuary for digital life. It moves away from the aggressive efficiency of enterprise tools toward a "Soft Productivity" aesthetic. The personality is calm, intentional, and tactical—designed to feel like a high-end physical stationery set translated into a digital canvas.

The style leverages **Minimalism** with a **Tactile** edge. It utilizes light, airy surfaces and a soft pastel palette to reduce cognitive load. Visual hierarchy is established through subtle tonal shifts and delicate borders rather than heavy shadows or complex gradients. The interface should feel spacious yet structured, providing a sense of "quiet order" for the user's work and personal data.

## Colors

The palette is built on a foundation of "Canvas" and "Surface" to create a layered environment.
- **Canvas (#F8F8FC):** Used for the background of the entire application window to provide a soft, non-white frame.
- **Surface (#FFFFFF):** Used for active workspaces, document editors, and primary content cards to ensure maximum legibility.
- **Accents:** Periwinkle and Pastel Blue are the primary functional accents for navigation and state. Soft Lilac and Blush Pink are reserved for specific organizational contexts (e.g., categorizing "Life" vs. "Work" or highlighting "Notes").
- **Contrast:** High-contrast elements are avoided. Primary text uses a soft Dark Charcoal to maintain readability without the harshness of pure black.

## Typography

This design system uses a single-typeface approach with **Inter** to maintain a systematic, clean look. The hierarchy is driven by weight and subtle size increments rather than dramatic scale. 

- **Readability:** Body text uses a generous 1.5x line height for comfortable, long-form reading in notes and documents.
- **Labels:** Use Medium and Semi-bold weights for metadata and UI controls to ensure they remain distinct from body content.
- **Desktop Focus:** The scale is optimized for desktop precision, favoring a "comfortable-compact" density that allows for high information density without feeling cluttered.

## Layout & Spacing

The layout follows a strict **8px rhythm**. It utilizes a "Panels and Overlays" model rather than a traditional rigid grid.

- **Workspace Layout:** A persistent left sidebar (240px) for navigation, an optional right sidebar (280px) for contextual tools, and a fluid central canvas.
- **Density:** We employ "comfortable-compact" spacing. Components like list items and buttons use 8px internal padding (vertical) and 12px (horizontal).
- **Margins:** Main content containers should maintain a 24px or 32px internal padding to ensure the "soft" brand feel isn't compromised by cramped data.

## Elevation & Depth

This design system eschews heavy drop shadows in favor of **Tonal Layering** and **Subtle Outlines**.

1.  **Level 0 (Canvas):** The base background layer (#F8F8FC).
2.  **Level 1 (Main Surface):** Floating panels and cards. Defined by a 1px solid border (#E0E0EB) and no shadow.
3.  **Level 2 (Overlays/Modals):** For temporary UI like menus or dialogs. These use a very soft, diffused shadow (0px 4px 20px rgba(112, 109, 140, 0.08)) and a white background to lift them off the canvas.
4.  **Interaction:** Hover states are indicated by a shift in background color to a lighter pastel (e.g., #F3E4F5) rather than a change in elevation.

## Shapes

The shape language is consistently "Soft-Rounded." 
- **Standard Radius:** 8px for buttons, input fields, and small cards.
- **Large Radius:** 12px to 16px for primary workspace containers and main application panels.
- **Consistency:** Never use sharp corners; even secondary elements like tags or checkboxes should have a minimum 2px to 4px radius to maintain the approachable aesthetic.

## Components

### Buttons
- **Primary:** Periwinkle background (#A7ABDE) with white text. 8px radius.
- **Secondary:** White background with #E0E0EB border. Text in #333333.
- **Ghost:** No background or border. Text in #706D8C. Used for low-priority actions.

### Input Fields
- White background, 1px border (#E0E0EB). 
- Focus state: Border changes to #A7ABDE with a 2px outer glow of the same color at 20% opacity.

### Cards & Workspaces
- Containers that hold user content should always be white (#FFFFFF) to provide a "clean sheet" feel against the lavender-white canvas.

### Chips & Tags
- Used for categorization. Use the pastel palette (Blush, Lilac, Blue) with 10% opacity backgrounds and full-saturation text of the same hue for high legibility and a soft look.

### Lists
- Clean rows with 1px bottom dividers (#E0E0EB). Hover state uses a subtle Lavender (#F3E4F5) background highlight.

### Icons
- Use thin-stroke (1.5px or 2px) line icons. Avoid filled icons unless indicating an active toggle state.