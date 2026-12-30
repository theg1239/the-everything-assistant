---
version: alpha
name: Space for The Everything Assistant
description: Implementation contract for student chat, interactive answers, settings, papers and the campus hub.
colors:
  dark:
    primary: "#bea4ff"
    on-primary: "#080d19"
    background: "#080d19"
    foreground: "#f3f5fd"
    surface: "#151d30"
    secondary: "#1a2337"
    muted: "#b7c0d5"
    border: "#313b53"
    danger: "#ff9e97"
    warning: "#ffc36c"
    workspace: "#0e1524"
    recess: "#050912"
    foreground-panel: "#222c44"
  light:
    primary: "#5c32c8"
    on-primary: "#ffffff"
    background: "#f4f3f8"
    foreground: "#151729"
    surface: "#eeedf4"
    secondary: "#e6e4ef"
    muted: "#535669"
    border: "#dedde7"
    danger: "#ac2e24"
    warning: "#884900"
    workspace: "#f4f3f8"
    recess: "#e5e3ed"
    foreground-panel: "#ffffff"
typography:
  title:
    fontFamily: Geist
    fontSize: 28px
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: -0.04em
  heading:
    fontFamily: Geist
    fontSize: 18px
    fontWeight: 600
    lineHeight: 1.4
  body:
    fontFamily: Geist
    fontSize: 16px
    fontWeight: 400
    lineHeight: 1.6
  metadata:
    fontFamily: Geist
    fontSize: 13px
    fontWeight: 400
    lineHeight: 1.6
  figure:
    fontFamily: Geist
    fontSize: 54px
    fontWeight: 600
    lineHeight: 1.1
    fontFeature: "'tnum' 1"
spacing:
  xs: 4px
  sm: 8px
  md: 12px
  lg: 16px
  xl: 20px
  group: 32px
  touch: 44px
rounded:
  none: 0px
  control: 10px
  message: 18px
  composer: 30px
  dialog: 26px
motion:
  state-change:
    duration: 175ms
    timingFunction: ease-out
components:
  sidebar-dark:
    backgroundColor: "{colors.dark.recess}"
    textColor: "{colors.dark.foreground}"
  list-dark:
    backgroundColor: "{colors.dark.surface}"
    textColor: "{colors.dark.foreground}"
  sidebar-light:
    backgroundColor: "{colors.light.recess}"
    textColor: "{colors.light.foreground}"
  list-light:
    backgroundColor: "{colors.light.surface}"
    textColor: "{colors.light.foreground}"
  screen-dark:
    backgroundColor: "{colors.dark.background}"
    textColor: "{colors.dark.foreground}"
  dialog-dark:
    backgroundColor: "{colors.dark.foreground-panel}"
    textColor: "{colors.dark.foreground}"
  question-dark:
    backgroundColor: "{colors.dark.secondary}"
    textColor: "{colors.dark.foreground}"
  delete-dark:
    backgroundColor: "{colors.dark.danger}"
    textColor: "{colors.dark.on-primary}"
  divider-dark:
    backgroundColor: "{colors.dark.border}"
  metadata-dark:
    textColor: "{colors.dark.muted}"
  screen-light:
    backgroundColor: "{colors.light.background}"
    textColor: "{colors.light.foreground}"
  dialog-light:
    backgroundColor: "{colors.light.foreground-panel}"
    textColor: "{colors.light.foreground}"
  question-light:
    backgroundColor: "{colors.light.secondary}"
    textColor: "{colors.light.foreground}"
  delete-light:
    backgroundColor: "{colors.light.danger}"
    textColor: "{colors.light.on-primary}"
  divider-light:
    backgroundColor: "{colors.light.border}"
  metadata-light:
    textColor: "{colors.light.muted}"
  send-dark:
    backgroundColor: "{colors.dark.primary}"
    textColor: "{colors.dark.on-primary}"
    size: "{spacing.touch}"
  send-light:
    backgroundColor: "{colors.light.primary}"
    textColor: "{colors.light.on-primary}"
    size: "{spacing.touch}"
  warning-dark:
    backgroundColor: "{colors.dark.workspace}"
    textColor: "{colors.dark.warning}"
  warning-light:
    backgroundColor: "{colors.light.workspace}"
    textColor: "{colors.light.warning}"
  result-row:
    typography: "{typography.body}"
    rounded: "{rounded.none}"
  composer:
    rounded: "{rounded.composer}"
    padding: "{spacing.sm}"
---

## Overview

Keep the assistant's answer on the page. Give the student's words a small right-aligned bubble. Give a collection one shared surface. Open the item at the point where the student chose it. Use the same paper result in chat, the hub and public search.

The six offline pages define layout and interaction. The live app owns authentication, account changes, uploads, model output and tool results. Keep its existing routes, security checks and permission boundaries.

## Colors

Use the HSL channels in styles/globals.css through the existing Tailwind utilities. Scope the following aliases to this interface. The hex values are the final rendered targets. Map the foreground, muted text, primary action, destructive text and borders to the corresponding roles in the front matter. Preserve the existing theme switch and primary foreground pairing. The alias for muted text maps to muted-foreground in the app.

| Level | Role | Dark | Light | Shadow |
| --- | --- | --- | --- | --- |
| 0 | Floor, phone conversation and home | #080d19 | #f4f3f8 | none |
| 1 | Panel, list base and phone composer | #151d30 | #eeedf4 | none when joined, lift when free |
| 2 | Card, opened result, account, room, reader and dialog | #222c44 | #ffffff | lift for a result, float for a reader or dialog |

On desktop use recess (#050912 / #e5e3ed) for the floor beneath the sidebar. Workspace (#0e1524 / #f4f3f8) is the desktop conversation panel. The paper heading and pager are a local fill on that panel. A selected row or message uses secondary (#1a2337 / #e6e4ef). Selection, the paper's white page and control tracks have no independent elevation. The desktop settings selection shares its detail fill, #151d30 / #ffffff. A detached light composer uses white.

| Shadow | Dark | Light |
| --- | --- | --- |
| lift | `0 3px 6px #0003, 0 14px 30px -10px #0008` | `0 2px 4px #00000009, 0 12px 28px -10px #00000026` |
| float | `0 6px 16px #0004, 0 24px 48px -8px #0009` | `0 4px 16px #0000000d, 0 20px 48px -8px #00000033` |
| field or theme track | `inset 0 2px 3px #0005` | `inset 0 2px 3px #00000010` |

Use only solid fills and neutral shadows. One lift per collection. Rows have no individual shadow. Only the interrupted action uses danger. Amber marks attendance risk and incorrect quiz choices. Pair each warning with a number, word or icon.

## Sign-in

The app name, two solid buttons and `CampusTower`, a line drawing of a real campus building modelled on a photo. No card. Every secondary action that starts something is a filled button, never bare text.

## Typography

Geist with tabular numbers. Set body at 1rem with 1.6 line height, questions at .9375rem with 1.5, actions and traces at .875rem, metadata at .8125rem. Use weight 400 for reading, 500 for actions and 600 for headings. The app name is the exception. Set it at weight 300, centred on sign-in and guest home, like the greeting. Never bold it. Headings use 1.2 to 1.4 line height. Course title 21px, page title 28px, settings title 34px. Use rem equivalents for all type. Document pages alone may use the PDF's typeface. The sample uses Georgia.

## Layout

Use a 4px spacing unit. Gaps inside controls are 4, 8 or 12px. Lists use 16px side padding. On phones up to 760px the thread has 16px gutters. Above that it has 24px gutters and a 710px cap. A long table scrolls inside its own focusable region with the first column fixed. Keep the document itself within the viewport. Use 100dvh with the app height fallback. Keep bottom controls clear of the safe area.

- Home keeps the 56px top strip. Center the greeting, composer and six existing questions in the remaining height. A 136px greeting slot uses weight 300 at 36px on phones and 48px on desktop. Use 24px phone gaps and 32px desktop gaps. The 768px composer wrapper has 12px phone or 16px desktop side insets. Wrap the pills in 672px with 8px gaps, 16px horizontal padding and fully rounded ends. Keep the existing time and name rules. The sample fixes the morning greeting for comparison.
- Phone chat uses a 60px row on the floor. Place menu and new chat in 44px targets with 14px corners. Center the title in a compact pill, truncate visually and preserve its full accessible name. Keep the history drawer at min(325px, 90vw) with 24px outside corners.
- Desktop chat starts 14px from the top beside a 264px sidebar. Use a 22px top-left corner and 1px edge (#29334a / #d1cfdd). The 56px header reserves 120px on the right. Cut the upper right down 40px along a 48px cubic curve with control points (26,0) and (18,40). Share and settings sit on the exposed floor. With history closed, keep open, search and new chat together on the left.

## Study hub

The stored page opens directly. Let its author choose what comes first, including a single sentence or an interactive sketch. Keep a 710px reading column with the chat gutters. Set the opening line at 2–3.375rem with 1.09 line height, section headings at 1.5rem and prose at 1.0625rem with 1.65 line height. Allow the opening line to scale down when enlarged text leaves less than 18rem of measure. Give consecutive parts 1.25rem of space. Keep charts, sketches, lists and controls in the flow of the text.

Live values share the type around them. Use weight 600 and a fine dotted underline. Tapping or focusing and activating a value opens its source and age. Let a sketch take its own height and use its description if it cannot run. Refresh values in place and keep the student's checks, answers, inputs and focus.

Put the page switcher above the text, with lookups and close at the far end. Keep one input below the page. The plus starts a separate page. Offer undo beside the sync line, which opens the age of each source and refresh. After overnight writing, keep feedback and undo for learned details at the end of the page.

On an empty page, put the input directly under the question. A student can begin with just their courses. Offer VTOP for personal details, and explain a paused login beside relink. When overnight writing is off, let a linked student turn it on beside a note about which records it uses. Offer practice as course topics arrive. Upload dates say when material appeared, never when the class covered a topic.

## Components

| Part | Anatomy and behavior |
| --- | --- |
| Message | Question uses 10px 15px padding and 18px corners except 6px at lower right. Put edit below the bubble alongside the trace, or beside a short question with no trace. Let it wrap independently. Keep 8px before the answer, 28px between turns. On send, put the question 16px below the scroll origin and reserve the remaining viewport while the answer grows. Show a round latest button when over 64px away. |
| Trace line | One 14px line with a 17px tool icon, action verb and 14px disclosure. Use a 44px touch target. Fold work into a completed line. Expand steps in place with a 20px indent. A source opens the matching record. Back restores the list and then the trace. |
| Result surface | Use a 20px outer corner and lift once. Keep 16px gutters. Use a 1px divider only between records. The final answer keeps copy, rating and regenerate beneath it. Older actions appear on hover or keyboard focus and stay available on touch. |
| Paper row | Title, code and count at left, year at right. The exam tabs have a 2px underline, 44px target and 16px gaps. A 34 by 43px paper symbol precedes exam, year and slot by 12px. Keep that metadata on one line when it fits. Put the archive below. The whole row opens. Show three per page and put previous and next beside the range. |
| Course row | Use 10px vertical padding, title over code and a 20px rate, with no chevron. Opening replaces the small rate with a 54px figure and attended count. Use one 26px tall mark per session with 2px phone gaps. Group by attendance status. Show projections and distance from 75% in a table with 8px vertical cell padding. The sample flags current rates below 77% to warn before the threshold. |
| Composer | Phone and home use 30px corners, 8px padding and a 44px circular send target. At desktop chat width, dock flush to the panel bottom. Use 20px top corners, square bottom corners, 12px padding, a 1px edge, a 5px secondary surround and a 1px outer keyline. Send has 12px corners there. Keep text at 16px and cap input height at 128px. Put the removable file tile above the text. Attach and think harder sit left. Keep send quiet until input, violet when ready, square stop glyph when running. |
| Reader | From 1000px reserve min(38vw, 600px) beside the live chat. Inset 14px around the reader, radius 24px, float shadow, 22px content padding. Use an 8px paper corner. On phones use a full page with a back arrow, 16px gutters and independent scroll. Preserve source, filter and position on return. |
| Sheet | Use a bottom dialog for confirmations on phones with 26px upper corners, 85dvh cap and 16px 20px 24px padding. Desktop dialogs cap at 480px with 24px corners. Use a neutral #0007 scrim. Keep the title and one close control together. Trap focus only in modal views. |
| Settings row | Phone settings owns a screen. The 48px avatar and name sit on the profile above the list, which overlaps by 20px. Each 64px row has an icon, name, live status and disclosure. Detail replaces navigation under the profile. Desktop uses a 1020px wide shell, max 730px tall, rail up to 368px and 28px detail corners. The selected row has 14px left corners and joins the page. Use 36px detail gutters and 56px rows, label left and one control right. |
| Field | Label above with 6px gap. Use 10px corners, 9px 12px padding and the inset shadow on #080d19 desktop dark, #0c1220 phone dark or #ecebf2 light. Use 16px text on phones. Allow fields to stack. A search glyph and input share one inset. |
| Segmented filter | Reserve the pressed track for theme selection. Use 14px outer and 11px inner corners with 3px inset. Three equal 44px controls carry aria-pressed. The paper filter uses underlined tabs. |
| Switch | The row owns the switch role and aria-checked. A 38 by 23px track has 3px padding, a 1px outline and a 15px knob. Move the knob to the far end and use the primary fill when checked. |
| Waiting | Text buttons keep their size and swap the label for a spinner after 120ms. Lists and pages show plain breathing lines after a short delay. An answer in progress says thinking with a shimmer beside a small building whose rooms light in turn. |
| Drawn campus | One set of real campus line buildings in `components/buildings.tsx` serves the hub compound, lookup sheets, tutorial walk and signed-out home band (`CampusScene`). Every building is drafted from photos at the same oblique angle with a shaded right side face and its own low-saturation tint from the app's violet family (violet, indigo, slate, mauve, rose, teal), defined as CSS variables for dark and light with no gradients. The hub arranges them as a layered campus compound with hills, roads, walkways, lawns, trees and lamps, using a wide panorama on desktop and a two-tier staggered layout on phones; rooms light when a landmark is pointed at, focused or in use. The tutorial walks along one drawing from dusk to sunrise and fills the screen on phones. |
| Lookup sheet | The building stands on the line under a light title. One search field, or for the mess two choices and seven days. Remember the mess and mark the next meal. |
| Toast | One status region sits 28px above the bottom, radius 12px, 11px 18px padding, inverse text and fill. Clear after 2200ms. Keep delete undo in history until acted on or replaced. |
| Sidebar row | Put search before new chat and hub. Pinned items precede date groups. Use 44px minimum row height, 10px horizontal inset and 12px selection corners. Reveal actions on hover or focus. Give touch a menu and long press. Rename in place. Enter saves, Escape cancels. |

## Interactive answers

Use ordinary answer text first. Add controls only when the student can act on a value. Use the same 710px reading column, a 20px gap and a single 1px rule with 16px top padding. Leave the controls on the page. Each example below works with the default styling.

- **Attendance.** Lead with the safe absence count. Place the course and code opposite a 44px tabular output. Show the fraction and distance from the threshold beneath it. A labelled native range has a 44px target, integer steps from 0 to 6 and a visible current value. Default to one missed class. Compute 2900 divided by (37 + missed), display one decimal and turn both the output and distance amber below 75%. The follow-up sends its exact label.
- **Quiz.** One SQL question at a time. Put progress above the 17px question, then 52px full-width choices with 28px letter circles. Lock the selection after one attempt. Mark the answer with a check and an incorrect pick with a cross. Explain why, advance on request and offer another attempt after the score.
- **Comparison.** Use two equal columns, a 24px gap and a thin divider. Stack below 761px with a 12px gap. Match course, code, 34px rate, count and 18px session marks across columns. Each disclosure calculates one more absence.
- **Revision plan.** Group by day. Pair a 20px checkbox with day, task and duration in a single 56px label. Strike completed tasks, update the live count and persist by message and item on this device. If storage fails, retain the current in-memory state.
- **Marks.** Use 44px rows, direct exam labels, 12px solid bars on a common zero to 100% scale and right-aligned values. Switching to percentages keeps the bars stationary. Preserve numerator and denominator in accessible text.
- **Streaming.** Render each usable part once. Keep the input node and its value while appending later text. Reserve a 44px continuation line. In the stream example the slider works immediately and the follow-up arrives six seconds later. Keep incomplete markup out of the transcript. Use plain text when data is invalid. The demo uses fixed sample data.

## States and motion

Show the most recent partial text under the resume status. Keep failed and stopped outcomes distinct and retry in the same turn. Edit uses a labelled textarea, cancel and send. Regenerate replaces the previous answer in place. Guest chat omits history and personal tools. Show the last three messages remaining and replace the composer at zero. Sign-in restores the personal question to the composer for review.

Login uses one 410px surface and 48px actions. Public papers use a 680px column with a labelled course search, clear recovery from empty or unavailable results, and the same reader. Loading and empty are separate states. Keep a stale schedule visible with its timestamp.

Use 2px violet keyboard focus with 2px offset, inset for clipped rows. Use transform and opacity only. Reveal a layer from its trigger over 175ms with cubic-bezier(.2,.8,.25,1). Shift the reading column and enter the reader together over 180ms. Exit over 145ms. Do not delay input or focus restoration. Skip movement under reduced motion. Back and Escape dismiss a single top layer and restore the opener.

When the phone layout has 19rem or less available, stack the theme choices and the open source records. Give settings detail the entire viewport. This keeps the profile from showing through behind enlarged text.

## Study hub pages

A page is one idea on one phone screen with space around it. The opening line uses the light weight of the home greeting, never bold. Body text is 17px with 32px between blocks. Live values take the primary color without an underline.

Anything a student can use sits on one raised card with 24px padding. Neighbouring controls and figures share a card, and two figures in a row sit side by side. Account notices stay in the quiet line above the composer, so they never push the page down.

## VTOP requests

A card is a recessed window on a raised edge. The window holds the work, the edge holds what to do next, and there is one filled action. Cancel is the x in the window's corner. Cards stop at 30rem.

A leave or night slip opens with a drawing of the sky over the trip: the sun's path from leaving to coming back, a moon for each night, stars where it is dark. It follows the times as they change. Set the destination in large light type with the type and reason beneath it. Never list a request as label and value rows, and never write VTOP's options into the app. Dates read as sat 2 jan and times as 7:00 pm.

## Icons

Every icon is drawn in `components/icons.tsx` on a 24 unit grid with a 1.5 line, like the campus tower. Closed shapes get a faint violet fill, the way the tower's windows are lit. Add a drawing there instead of installing an icon package.

## Shared pieces

- `FrontDoor`: sign in and verification. One title, one thing to do, the tower behind.
- `PublicShell` and `FeaturePage`: pages open to everyone. Each one holds the working thing, such as today's menu or the attendance planner, not a list of prompts.
- `CampusScene`: the campus on the bottom edge of the hub and public pages. Buildings stand at staggered depths with plain names on the ground. No roads, boxes or stalks.
- `Steady`: keeps a card at its tallest height, so choosing an option moves nothing.
- `Faces`: people as photos. The name shows on hover, focus or tap.
- Music lives in the sidebar over the chat list, and in a sheet on phones. A song in an answer is a `SongCard`, which plays from there.
- Toasts are one short line in the theme's own colours.
- `linkPreview`: the picture, title and line a page shows when its link is sent. The pictures are the tutorial walk with a light title, drawn by `scripts/link-previews.mts`.
