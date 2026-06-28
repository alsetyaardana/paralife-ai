---
name: Tactical Calm
colors:
  surface: '#f7fafc'
  surface-dim: '#d7dadc'
  surface-bright: '#f7fafc'
  surface-container-lowest: '#ffffff'
  surface-container-low: '#f1f4f6'
  surface-container: '#ebeef0'
  surface-container-high: '#e5e9eb'
  surface-container-highest: '#e0e3e5'
  on-surface: '#181c1e'
  on-surface-variant: '#44474c'
  inverse-surface: '#2d3133'
  inverse-on-surface: '#eef1f3'
  outline: '#74777d'
  outline-variant: '#c4c6cd'
  surface-tint: '#4f6073'
  primary: '#041627'
  on-primary: '#ffffff'
  primary-container: '#1a2b3c'
  on-primary-container: '#8192a7'
  inverse-primary: '#b7c8de'
  secondary: '#545f72'
  on-secondary: '#ffffff'
  secondary-container: '#d5e0f7'
  on-secondary-container: '#586377'
  tertiary: '#00162e'
  on-tertiary: '#ffffff'
  tertiary-container: '#002b51'
  on-tertiary-container: '#5994da'
  error: '#ba1a1a'
  on-error: '#ffffff'
  error-container: '#ffdad6'
  on-error-container: '#93000a'
  primary-fixed: '#d2e4fb'
  primary-fixed-dim: '#b7c8de'
  on-primary-fixed: '#0b1d2d'
  on-primary-fixed-variant: '#38485a'
  secondary-fixed: '#d8e3fa'
  secondary-fixed-dim: '#bcc7dd'
  on-secondary-fixed: '#111c2c'
  on-secondary-fixed-variant: '#3c475a'
  tertiary-fixed: '#d3e4ff'
  tertiary-fixed-dim: '#a2c9ff'
  on-tertiary-fixed: '#001c38'
  on-tertiary-fixed-variant: '#004881'
  background: '#f7fafc'
  on-background: '#181c1e'
  surface-variant: '#e0e3e5'
typography:
  display-lg:
    fontFamily: Inter
    fontSize: 32px
    fontWeight: '700'
    lineHeight: 40px
    letterSpacing: -0.02em
  headline-md:
    fontFamily: Inter
    fontSize: 24px
    fontWeight: '600'
    lineHeight: 32px
    letterSpacing: -0.01em
  headline-md-mobile:
    fontFamily: Inter
    fontSize: 20px
    fontWeight: '600'
    lineHeight: 28px
  title-sm:
    fontFamily: Inter
    fontSize: 18px
    fontWeight: '600'
    lineHeight: 24px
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
  label-caps:
    fontFamily: Inter
    fontSize: 12px
    fontWeight: '700'
    lineHeight: 16px
    letterSpacing: 0.05em
  label-sm:
    fontFamily: Inter
    fontSize: 12px
    fontWeight: '500'
    lineHeight: 16px
rounded:
  sm: 0.25rem
  DEFAULT: 0.5rem
  md: 0.75rem
  lg: 1rem
  xl: 1.5rem
  full: 9999px
spacing:
  base: 8px
  container-padding: 20px
  gutter: 16px
  stack-sm: 4px
  stack-md: 12px
  stack-lg: 24px
---

## Brand & Style

The design system is engineered as a "Personal Operating System," prioritizing high-agency utility and cognitive clarity. The brand personality is **Structured, Tactical, and Calm**. It avoids the clutter of traditional productivity apps in favor of a clean, executive interface that feels like a professional tool rather than a toy.

The visual style is **Corporate / Modern** with a heavy influence from **Material Design 3**, modified for higher density and tactical precision. It utilizes a "Utility-First" aesthetic: every element serves a functional purpose, using whitespace not just for beauty, but as a separator for complex data sets. The emotional response should be one of "controlled focus"—reducing the anxiety of a busy life through rigid structural integrity and soothing, professional tones.

## Colors

The palette is anchored in **Deep Blues and Slate Greys** to provide a sense of architectural stability. 

- **Primary (#1A2B3C):** Used for core structural elements, high-level headers, and primary actions. It is a deep, "Midnight Navy" that feels more professional than pure black.
- **Secondary (#4A5568):** Used for iconography, secondary text, and borders to maintain a softer but legible hierarchy.
- **Backgrounds:** A tiered system of cool greys. The base layer is `#F7FAFC`, with elevated surfaces using pure white `#FFFFFF` to create a distinct "card-on-canvas" feel.
- **Accents:** Status colors are intentionally desaturated to avoid "alert fatigue." Finance is represented by a forest green, focus by a clear sapphire, and success by a deep charcoal to maintain the tactical aesthetic.

## Typography

This design system utilizes **Inter** exclusively to ensure a systematic, utilitarian feel. The hierarchy is strict to support both English and Indonesian—the latter often having longer word lengths, requiring robust line heights.

**Key Rules:**
- **No Tiny Text:** Minimum font size is 12px for labels; 14px for standard body text to ensure high legibility on mobile devices.
- **Weight as Hierarchy:** Use Bold (700) and Semi-Bold (600) for structural scanning, and Regular (400) for content consumption.
- **Letter Spacing:** Headlines use a slight negative tracking (-0.02em) to feel "tighter" and more modern, while small labels use positive tracking (0.05em) for clarity.

## Layout & Spacing

The layout follows a **Fluid Grid** model optimized for the Android handheld form factor. It uses an **8px base unit** for all dimensions to ensure alignment with the Android 8dp grid.

- **Margins:** 20px lateral margins on mobile to provide "breathing room" that separates content from the device hardware edges.
- **Grid:** A 4-column grid for mobile and an 8-column grid for tablets.
- **Stacking:** Use `stack-md` (12px) for related items within a card and `stack-lg` (24px) to separate distinct functional blocks or sections. 
- **Safe Areas:** Adhere strictly to system bars (Status Bar, Navigation Bar) using dynamic padding to ensure no interactive elements are obscured.

## Elevation & Depth

Hierarchy is achieved primarily through **Tonal Layers** rather than heavy shadows. This maintains the "tactical" and clean look.

- **Level 0 (Background):** `#F7FAFC` - The "ground" layer.
- **Level 1 (Cards/Sheet):** Pure `#FFFFFF` with a 1px stroke of `#E2E8F0`. This is the primary surface for interaction.
- **Level 2 (Active/Floating):** Use a very subtle, highly diffused shadow (0px 4px 12px rgba(0,0,0,0.05)) for elements that are physically "above" the UI, like Bottom Sheets or active Floating Action Buttons.
- **Contrast:** High contrast is maintained by using the Primary navy color against light surfaces. Avoid "ghost" buttons; prefer solid, low-tint backgrounds for secondary actions.

## Shapes

The shape language is **Rounded but Professional**. We use a `0.5rem` (8px) base radius which bridges the gap between the overly-round "playful" consumer apps and the "sharp" legacy enterprise apps.

- **Standard Components:** 8px (Buttons, Input Fields, Cards).
- **Small Components:** 4px (Checkboxes, mini-tags).
- **Large Components:** 16px - 24px (Bottom Sheets top corners, large container groupings).
- **Icons:** Use "Rounded" or "Filled" icon sets (e.g., Material Symbols) with a consistent 2px stroke weight.

## Components

- **Cards:** The primary container. Must have a 1px border. No heavy drop shadows. Padding should be uniform at 16px.
- **Buttons:**
  - *Primary:* Solid `#1A2B3C` with white text. 
  - *Secondary:* Subtle blue-grey tint background with `#1A2B3C` text.
  - *Shape:* 8px radius, height 48px for touch targets.
- **Chips:** Used for filtering and status. Backgrounds should be very light (5% opacity of the accent color) with high-contrast text.
- **Inputs:** Outlined style only. The border-color shifts to `#3182CE` (Focus) on active state. Labels should stay visible (floating label or top-aligned).
- **Bottom Sheets:** Use for complex inputs or sub-navigation. Should have a clear "handle" at the top and a 24px top-corner radius.
- **Navigation:** Bottom navigation bar using the Deep Navy for active icons and Slate Grey for inactive. Labels are mandatory (no icon-only nav) to support clear Indonesian terminology (e.g., *Beranda*, *Keuangan*, *Fokus*).