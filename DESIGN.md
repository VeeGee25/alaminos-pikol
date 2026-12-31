---
name: Alaminos Pikol
description: Pickleball court booking for Alaminos City, Pangasinan.
colors:
  court-green: "#1f6b45"
  court-green-hover: "#175536"
  court-green-light: "#dcefe3"
  court-green-dark: "#143f2a"
  court-green-deep: "#0f3221"
  on-court-green: "#ffffff"
  pickle-accent: "#c9d94b"
  on-pickle-accent: "#1c2421"
  cream: "#faf6ec"
  paper: "#fffdf7"
  sand-line: "#e8e1cf"
  ink: "#1c2421"
  ink-muted: "#5f6b64"
  dashboard-ground: "#f8faf8"
  dashboard-surface: "#ffffff"
  dashboard-line: "#e5ebe6"
  sea: "#bfe0d4"
  sea-deep: "#86bfa9"
  sand: "#f3e9cf"
  leaf: "#2f8a5b"
  pending: "#92400e"
  pending-soft: "#fef3c7"
  closed: "#4b5563"
  closed-soft: "#e5e7eb"
  openplay: "#4d5a0f"
  openplay-soft: "#eef3c4"
  error: "#b42318"
  error-soft: "#fde8e6"
typography:
  display:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "3rem"
    fontWeight: 800
    lineHeight: 1.02
    letterSpacing: "-0.025em"
  headline:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "2.25rem"
    fontWeight: 800
    lineHeight: 1.11
    letterSpacing: "-0.025em"
  page-title:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 700
    lineHeight: 1.33
  title:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 700
    lineHeight: 1.56
  body:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.43
  input:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 600
    lineHeight: 1.33
  eyebrow:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 600
    lineHeight: 1.33
    letterSpacing: "0.16em"
rounded:
  lg: "8px"
  xl: "12px"
  2xl: "16px"
  card: "20px"
  dialog: "32px"
  full: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  card: "20px"
  xl: "24px"
components:
  button-primary:
    backgroundColor: "{colors.court-green}"
    textColor: "{colors.on-court-green}"
    rounded: "{rounded.xl}"
    padding: "0 20px"
    height: "44px"
  button-primary-hover:
    backgroundColor: "{colors.court-green-hover}"
  button-secondary:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.xl}"
    height: "44px"
  button-secondary-hover:
    backgroundColor: "{colors.court-green-light}"
  button-accent:
    backgroundColor: "{colors.pickle-accent}"
    textColor: "{colors.on-pickle-accent}"
    rounded: "{rounded.xl}"
    height: "48px"
  input:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    typography: "{typography.input}"
    rounded: "{rounded.xl}"
    padding: "0 12px"
    height: "44px"
  card:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.card}"
    padding: "{spacing.card}"
  badge-pending:
    backgroundColor: "{colors.pending-soft}"
    textColor: "{colors.pending}"
    typography: "{typography.label}"
    rounded: "{rounded.full}"
    padding: "2px 10px"
  calendar-cell-available:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    height: "44px"
  calendar-cell-selected:
    backgroundColor: "{colors.court-green}"
    textColor: "{colors.on-court-green}"
    rounded: "{rounded.lg}"
---

# Design System: Alaminos Pikol

## Overview

**Creative North Star: "The Neighborhood Court"**

Alaminos Pikol feels like the local court on a good evening: warm, lively and familiar up front, with a plain, clear schedule behind it. The landing page carries the liveliness through layered court scenery, a moving pickleball and big headlines. The booking, account and dashboard screens stay calm so availability, money and deadlines read at a glance.

The base is deep court green on cream, with a yellow-green ball color used in small doses. Controls are rounded and large enough for a thumb. Public screens sit on cream; owner and admin dashboards use the same components on a cooler, near-white ground so long work sessions feel like a tool.

It should never look like corporate software, a generic startup template, a loud sports promo or a children's game.

**Key Characteristics:**
- Deep green and cream, with yellow-green as a spark.
- Rounded controls (12px) and rounder cards (20px).
- 44px minimum touch targets.
- One typeface, Geist, with contrast from weight and size.
- Lively landing page, quiet task screens.
- Status always carries a word or icon as well as a color.

## Colors

A court-green and cream palette with a single bright ball color and a set of paired status tints.

### Primary
- **Court Green** (#1f6b45): primary buttons, links, active navigation, focus rings, the browser theme color. Also the "booked" and "success" states.
- **Court Green Pressed** (#175536): hover on filled green.
- **Mint Wash** (#dcefe3): hover fill on quiet controls, selection highlight, booked and success tints.
- **Shaded Green** (#143f2a) and **Night Green** (#0f3221): dark landing sections and the dashboard sidebar.

### Secondary
- **Pickleball Yellow-Green** (#c9d94b): accent buttons, check bullets and headline highlights. Text on it is Ink (#1c2421).

### Tertiary
Landing artwork only.
- **Sea** (#bfe0d4), **Deep Sea** (#86bfa9), **Sand** (#f3e9cf), **Leaf** (#2f8a5b).

### Neutral
- **Cream** (#faf6ec): the public page background.
- **Paper** (#fffdf7): cards, inputs, header menus and available calendar cells.
- **Sand Line** (#e8e1cf): borders and dividers.
- **Ink** (#1c2421): body text.
- **Muted Ink** (#5f6b64): hints, captions, inactive navigation.
- **Dashboard Ground / Surface / Line** (#f8faf8 / #ffffff / #e5ebe6): replace Cream, Paper and Sand Line inside owner and admin dashboards.

### Status
Each state is a strong color for text and icons plus a soft fill: **Pending** amber (#92400e on #fef3c7), **Closed** grey (#4b5563 on #e5e7eb), **Open Play** olive (#4d5a0f on #eef3c4), **Error** red (#b42318 on #fde8e6). Booked and Success reuse Court Green on Mint Wash.

### Named Rules
**The Ball Spark Rule.** Yellow-green is a fill behind Ink or a highlight on dark green. It is never text on cream or paper.

**The Token Rule.** Interface colors come from the tokens in `app/globals.css`. Raw hex is reserved for third-party brand marks and artwork.

## Typography

**Display and Body Font:** Geist (with ui-sans-serif, system-ui, sans-serif)

**Character:** One clean, modern sans across the product. Extra-bold and tight for the landing page, regular and compact for tasks.

### Hierarchy
- **Display** (800, 3rem rising to 3.75rem and 4.5rem, line-height 1.02, tight tracking): the landing hero headline.
- **Headline** (800, 2.25rem rising to 3rem, tight tracking): landing section headings.
- **Page Title** (700, 1.5rem): the h1 of app pages.
- **Title** (700, 1.125rem): panel and card headings.
- **Body** (400, 0.875rem): the default for app screens, lists and helper copy. Landing copy steps up to 1rem or 1.125rem.
- **Input** (400, 1rem): text fields and textareas, so phones do not zoom on focus.
- **Label** (600, 0.75rem): badges and captions. Field labels are 0.875rem at 500.
- **Eyebrow** (600, 0.75rem, 0.16em, uppercase): the small line above some landing headings.

### Named Rules
**The Steady Numbers Rule.** Prices, counts and calendar cells use tabular figures.

## Layout

Content is centered at 72rem (public) or 80rem (dashboards), with 16px side padding on phones and 24px from 640px up. App pages use 24px vertical padding, 40px from 768px. Landing sections breathe more, at 64px to 96px.

The layout is phone-first. Below 768px a five-item tab bar is fixed to the bottom and respects the safe area; a 64px sticky header sits on top. Dashboards show a 256px sidebar from 1024px and a horizontally scrolling pill row below it. The court calendar shows one day with day tabs on phones and seven days from 768px.

Spacing follows Tailwind's 4px scale, mostly 8px, 12px and 16px within components and 20px inside cards. Breakpoints are 640, 768, 1024 and 1280px.

## Elevation & Depth

Depth is mostly tonal: paper on cream, separated by a 1px line and a soft shadow. Stronger shadows mean something floats above the page. Glass adds a second kind of depth for surfaces that sit over imagery or over the page itself.

### Shadow Vocabulary
- **Resting** (`box-shadow: 0 1px 3px 0 rgb(0 0 0 / 0.1), 0 1px 2px -1px rgb(0 0 0 / 0.1)`): cards, stat tiles, active nav pills.
- **Floating** (`box-shadow: 0 10px 15px -3px rgb(0 0 0 / 0.1), 0 4px 6px -4px rgb(0 0 0 / 0.1)`): the sticky booking bar and menus.
- **Hero lift** (`box-shadow: 0 20px 25px -5px rgb(0 0 0 / 0.2), 0 8px 10px -6px rgb(0 0 0 / 0.2)`): the search panel over the hero scene.
- **Glass** (tinted gradient, 22px backdrop blur, lit inner rim, `0 10px 30px rgb(20 63 42 / 0.14)`): the login and owner-guide dialogs, and optionally landing panels.

### Named Rules
**The Glass Needs a View Rule.** Glass is for dialogs and landing panels that have something behind them to blur. Task screens and dashboards use solid surfaces. Glass falls back to solid Paper when the user asks for reduced transparency.

## Shapes

Soft and consistent. Controls, inputs, alerts and nav items use 12px corners. Cards and large panels use 20px. Calendar cells use 8px so a dense grid stays crisp. Glass dialogs use 32px. Badges, toggles, tabs and avatars are fully round. Borders are 1px; the focus ring is a 3px Court Green outline offset by 2px. Map pins are a rotated teardrop.

## Components

### Buttons
Solid, rounded and thumb-sized.
- **Shape:** 12px corners, 44px tall (48px large), 600 weight, 8px icon gap.
- **Primary:** Court Green with white text; hover deepens to Court Green Pressed.
- **Secondary:** Paper with a Sand Line border; hover fills Mint Wash.
- **Ghost:** green text, Mint Wash on hover.
- **Accent:** yellow-green with Ink text; hover dims slightly.
- **Danger / Danger-soft:** solid red for the destructive action itself, tinted red for the control that leads to it.
- **Outline-light:** for dark green sections.
- **Disabled:** 60% opacity with a not-allowed cursor.

### Badges
Small full pills, 600 at 0.75rem, soft fill with strong text. Tones: neutral, success, warning, error, accent (Open Play).

### Cards
20px corners, Paper, 1px Sand Line, resting shadow, 20px padding. Dashboard stat cards add a round icon well and turn amber when they need attention; clickable cards take a green border on hover.

### Inputs
Paper fill, 1px Sand Line, 12px corners, 44px tall, 16px text. Invalid fields take a red border and a message linked to the field. Selects stay native for phone pickers, with a custom chevron. On/off settings use a 44 by 24px switch.

### Alerts
Tinted box with 12px corners, an icon and a hidden tone label for screen readers.

### Navigation
The header is a translucent, blurred cream bar with the logo and name in Court Green. The phone tab bar puts a 24px icon over an 11px label, green when active. Dashboard sidebars are Night Green with a filled green pill for the current page and hill artwork at the foot. Page tabs come as pills, underlined tabs or a segmented control.

### Court Calendar (signature)
A grid of 44px cells with 8px corners. Available cells are Paper with a ring and a price; the picked range turns solid Court Green with a check. Pending, Booked, Open Play, Closed, Outside hours and Past each have their own tint and word, matched by a legend. The player's own booking gets a green ring. A summary bar with the total sticks above the tab bar while hours are selected.

### Landing Scenes (signature)
The parallax hero, the scrolling pickleball, the phone animation and section fade-ins (0.7s ease-out, 2rem rise). Content stays visible without JavaScript and for reduced-motion users.

## Do's and Don'ts

### Do:
- **Do** use the color tokens and the shared components in `components/ui/` before writing a new style.
- **Do** keep touch targets at least 44px.
- **Do** pair every status color with a word or icon.
- **Do** keep text at WCAG AA contrast, including text over hero imagery and glass.
- **Do** give motion a reduced-motion path and keep content visible without it.
- **Do** keep liveliness on the landing page and keep booking and dashboard screens calm.
- **Do** use glass only where something sits behind it, with the solid fallback.

### Don't:
- **Don't** make it look like corporate software: cold grey dashboards and enterprise booking screens.
- **Don't** make it look like a generic startup template: purple gradients and rows of identical feature cards.
- **Don't** make it a loud sports promo: neon, dark and aggressive, or betting-app styling.
- **Don't** make it childish: cartoon or bubbly game decoration.
- **Don't** set yellow-green text on cream or paper.
- **Don't** put glass behind dense task content such as the calendar, tables or forms on dashboard pages.
