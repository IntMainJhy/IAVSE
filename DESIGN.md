---
name: IAVSE
description: Content-first resource, community and blog interfaces with opaque white, gray and black controls.
colors:
  background: '#ffffff'
  foreground: '#19171c'
  secondary: '#5e5965'
  subtle: '#716b78'
  muted: '#f5f4f6'
  border: '#e8e5eb'
  focus: '#353039'
  selection: '#e8e6ec'
  home-foreground: '#202023'
  home-body: '#636369'
  home-action-hover: '#38383d'
  home-border: '#e9e9ed'
  home-soft: '#f4f4f6'
  home-selection: '#e6e6e9'
  home-selection-foreground: '#17171b'
  header-foreground: '#242424'
  header-muted: '#67676d'
  header-focus: '#242424'
  glass-header-high: rgb(255 255 255 / .86)
  glass-header-low: rgb(255 255 255 / .65)
  glass-track: rgb(230 230 235 / .27)
  glass-inactive: '#5b5b60'
  glass-selected: '#202022'
  glass-lens-high: rgb(255 255 255 / .76)
  glass-lens-low: rgb(255 255 255 / .47)
  mist-left: '#ace1ca'
  mist-right: '#b6d9f5'
  mist-soft: rgb(214 239 229 / .20)
  mist-right-soft: rgb(217 239 248 / .22)
  home-dark-canvas: '#15191b'
  home-dark-surface: '#201f25'
  home-dark-foreground: '#f2eff5'
  home-dark-body: '#b7b1bf'
  home-dark-action-hover: '#d9d4e0'
  home-dark-border: '#38353f'
  home-dark-soft: '#2b2931'
  home-dark-selection: '#4b435a'
  header-dark-muted: '#c2bbca'
  header-dark-glass-high: rgb(32 32 38 / .5)
  header-dark-glass-low: rgb(24 24 30 / .3)
  header-dark-edge: rgb(255 255 255 / .18)
  header-dark-panel: rgb(37 32 45 / .97)
  header-dark-soft: '#38313f'
  header-dark-on-action: '#201b25'
  glass-dark-track-high: rgb(255 255 255 / .055)
  glass-dark-track-low: rgb(255 255 255 / .02)
  glass-dark-edge: rgb(255 255 255 / .12)
  glass-dark-lens-high: rgb(255 255 255 / .19)
  glass-dark-lens-low: rgb(255 255 255 / .055)
  glass-dark-lens-edge: rgb(255 255 255 / .28)
  glass-dark-highlight: rgb(255 255 255 / .38)
  glass-dark-inactive: '#c7c3cd'
  glass-dark-hover: rgb(255 255 255 / .065)
  glass-dark-selected: rgb(255 255 255 / .13)
  glass-dark-focus: '#e9e5ee'
  glass-dark-track-fallback: '#27272d'
  glass-dark-lens-fallback: '#414147'
  dark-canvas: '#171b1d'
  dark-background: '#202629'
  dark-foreground: '#f5f2f8'
  dark-secondary: '#ccc5d3'
  dark-subtle: '#aaa1b4'
  dark-muted: '#302b36'
  dark-border: '#443b4d'
  dark-focus: '#e0d9e8'
  dark-selection: '#51475e'
  success: '#21613d'
  error: '#b42318'
  dark-success: '#83d4a1'
  dark-error: '#ffb4ab'
typography:
  display:
    fontFamily: '"IAVSE Display", "Songti SC", serif'
    fontSize: clamp(35px, 3.5vw, 48px)
    fontWeight: 400
    lineHeight: 1.32
    letterSpacing: -0.02em
  wordmark:
    fontFamily: '"IAVSE Wordmark", Georgia, serif'
    fontSize: 33px
    fontWeight: 600
    lineHeight: 1
    letterSpacing: -0.025em
  section-heading:
    fontFamily: '"IAVSE Display", "Songti SC", serif'
    fontSize: clamp(25px, 2.3vw, 30px)
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: -0.015em
  body:
    fontFamily: '"IAVSE Sans", ui-sans-serif, system-ui, sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol", "Noto Color Emoji",
      "PingFang SC", "Microsoft YaHei", sans-serif'
    fontSize: 15px
    fontWeight: 400
    lineHeight: 1.7
  introduction:
    fontSize: 15px
    fontWeight: 400
    lineHeight: 1.8
  card-title:
    fontSize: 18px
    fontWeight: 600
    lineHeight: 1.55
  card-body:
    fontSize: 14px
    fontWeight: 400
    lineHeight: 1.8
  action:
    fontSize: 14px
    fontWeight: 500
  label:
    fontSize: 14px
    fontWeight: 400
  metadata:
    fontSize: 12px
    fontWeight: 400
    lineHeight: 1.5
  home-body:
    fontFamily: '"IAVSE Sans", ui-sans-serif, system-ui, sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol", "Noto Color Emoji",
      "PingFang SC", "Microsoft YaHei", sans-serif'
    fontSize: 15px
    fontWeight: 400
    lineHeight: 1.65
  application-heading:
    fontSize: 36px
    fontWeight: 500
    lineHeight: 1.45
    letterSpacing: -0.02em
  application-display:
    fontFamily: '"IAVSE Display", "Songti SC", serif'
    fontSize: 40px
    fontWeight: 400
    lineHeight: 1.4
  glass-label:
    fontSize: 14px
    fontWeight: 500
    lineHeight: 1.4
rounded:
  tool: 8px
  preview: 10px
  control: 12px
  card: 16px
  account-menu: 18px
  pill: 999px
spacing:
  glass-inset: 4px
  action-gap: 10px
  gutter-small: 16px
  feed-gap: 20px
  card-inset-mobile: 16px 18px
  application-card-inset: 22px
  card-inset-block: 18px
  application-gap: 24px
  card-inset-inline: 22px
  board-gap: 18px
  space-inset: 28px
  gutter: 40px
components:
  button-primary:
    backgroundColor: '{colors.foreground}'
    textColor: '{colors.background}'
    rounded: '{rounded.control}'
    padding: 10px 16px
    height: 44px
  button-secondary:
    backgroundColor: '{colors.background}'
    textColor: '{colors.foreground}'
    rounded: '{rounded.control}'
    padding: 10px 16px
    height: 44px
  home-button-primary:
    backgroundColor: '{colors.home-foreground}'
    textColor: '{colors.background}'
    typography: '{typography.action}'
    rounded: '{rounded.control}'
    padding: 9px 18px
    height: 44px
  home-button-primary-hover:
    backgroundColor: '{colors.home-action-hover}'
  home-button-secondary:
    backgroundColor: '{colors.background}'
    textColor: '{colors.home-foreground}'
    typography: '{typography.action}'
    rounded: '{rounded.control}'
    padding: 9px 18px
    height: 44px
  navigation:
    textColor: '{colors.header-foreground}'
    typography: '{typography.glass-label}'
    rounded: '{rounded.pill}'
    padding: 6px
  header-frame:
    backgroundColor: transparent
    textColor: '{colors.header-foreground}'
    typography: '{typography.label}'
    padding: 8px 0
    height: 72px
  glass-switch:
    backgroundColor: '{colors.glass-track}'
    textColor: '{colors.glass-inactive}'
    typography: '{typography.glass-label}'
    rounded: '{rounded.pill}'
    padding: 4px
  glass-switch-item:
    textColor: '{colors.glass-inactive}'
    rounded: '{rounded.pill}'
    padding: 9px 16px
    height: 42px
  glass-switch-selected:
    textColor: '{colors.glass-selected}'
  application-card:
    backgroundColor: '{colors.background}'
    textColor: '{colors.foreground}'
    rounded: '{rounded.card}'
  community-card:
    backgroundColor: '{colors.background}'
    textColor: '{colors.home-foreground}'
    rounded: '{rounded.card}'
    padding: 18px 22px
  space-card:
    backgroundColor: '{colors.background}'
    textColor: '{colors.home-foreground}'
    rounded: '{rounded.card}'
    padding: 20px 22px
  application-input:
    backgroundColor: '{colors.background}'
    textColor: '{colors.foreground}'
    rounded: '{rounded.control}'
    padding: 10px 14px
    height: 44px
  filter-selected:
    backgroundColor: '{colors.muted}'
    textColor: '{colors.foreground}'
    rounded: '{rounded.pill}'
---

## Public website · 2026-12-29

The public directory and calendar share a white canvas, navy text (#222844), indigo actions (#494fb7), pale blue selection states and thin borders. Use the [platform tokens](src/app/platform-refresh.css) and the shared 1240px content width for public sections. Member sites, template previews, administration and the editor keep their own layouts and colors.

Keep the IAVSE wordmark visible on phones. The header underlines the active section. The More menu groups desktop downloads, Vibe SSH and the project repositories. The announcement strip shows one still headline and expands on request. The mobile dock keeps resources, competitions, community, blogs, About and account access within reach.

Calendar entries use individual date blocks. Keep the desktop search, six selectors and month panel visible. Phones expose filters and dates on demand. The illustrated spotlight opens event details and prioritizes confirmed recent registration openings, recent additions, then approaching deadlines. It supports swipes, keyboard arrows, a pause control and reduced motion.

## Previous direction · 2026-11-19 · Lime directory and Sea breeze About

This direction follows the user's supplied screenshot and supersedes earlier appearance notes below. The public platform has one white, ink and lime appearance: `#ffffff`, `#191919`, `#686868`, `#e7e7e7`, with `#e3fa68` sampled from the reference. Lime carries the top announcement strip, selected quick filters and small interaction feedback; text on lime stays dark. Keep IAVSE's existing mark and wordmark, real accounts, locale controls and repositories. Use rounded search fields and navigation pills, readable source metadata and four-column desktop covers. The directory remains the Home route; query, favorites, pagination and preview permissions stay shared with `/resources`.

Enable the default announcement strip with real links to resources, blogs and About. Respect explicitly saved administrator settings, and keep disabled drafts private. The strip can pause, stops on hover/focus, supports reduced motion and can be dismissed for the current tab without leaving an empty spacer.

About combines the retained **Sea breeze / 海风来信** illustration and local canvas motion with the former Home's resource, community and personal-space introduction. The existing About story, journey, technology stack and contact destinations are integrated below it. There is no appearance chooser; old saved style values continue to resolve to the one light public appearance. Sea breeze is a section on About, never a global background.

Blog spaces restore the existing draggable 3D gallery, camera focus, previews and keyboard controls. It uses the permission-checked curated selection or public directory plus clearly identified fictional template examples, bounded by the same gallery limit and loading queue as `/api/blog-gallery`. The complete searchable server-rendered directory below contains only reviewed, public and discoverable members. Built-in examples stay separate and collapsed. Member-authored pages, images, canvases and template appearances remain independent.

Microinteraction language: 140ms press, 240ms hover/focus colour and 480ms image easing; motion uses transform/opacity. Respect reduced motion, and stop scene work when hidden, offscreen or navigating. Validate desktop and phone layouts, search, filters/history, favorites, preview dismissal and focus return, gallery keyboard/camera selection and announcement closure. Save screenshots and other local acceptance evidence outside the public repository.

### Toolkit and playful motion · 2026-11-19

The owner requested emoji accents, a search orbit and distinctive featured recommendations. Use small decorative emoji in the announcement strip and selected-tool cards; keep ordinary action icons recognizable. Four CSS motion-path chips orbit the central search field, pause on hover/focus or an explicit pause control, and become still under reduced motion. The featured toolkit has real Skill and website destinations, a horizontally scrollable phone layout, and tiny original previews that animate on hover or keyboard focus. Do not invent popularity, reviews or usage counts.

Hallmark, Stageshow, Dimensional Drawing and Brand Identity are the four explicitly selected installed skills. Give them independently written, localized instructions, examples, prompts and complete pinned download packages with original notices. Their collection aliases and the original source identities remain stable. Package details are recorded in [creator Skill notices](docs/licenses/creator-skills.md). Ordinary directory entries still link upstream.

Keep the outgoing content readable and show destination feedback on native navigation links, with bounded intent prefetch. Avoid a global loading boundary around public documents: it turns late not-found responses into successful HTTP shells and requires script-based replacement inside inert previews. Prioritize the AI Skills tab during idle time, warm an eligible destination on press, preserve slow-network/data-saving exclusions, and never preload private account routes. Validate performance using a production build because development performs route compilation on first visit.

### Catalog refinement · 2026-11-19

Skills use compact task diagrams, a clear name and summary, compatible-tool chips, then the real repository and installation/license links. Avoid the repeated category cover; keep the full descriptions and all supported tools on detail pages. Documents form a grouped reading index with small page marks. Website/tool cards show a local typographic identity, purpose and actual hostname without remote favicon requests. These server-rendered lists add no client animation runtime; hover/focus responses use CSS and reduced-motion fallbacks. Reuse white/ink/lime with the existing small blue, mint and peach accents.

The sign-in entry uses an ink pill, lime person mark and a short directional response. Legal consultation retains the supplied regular CNY 100/hour rate and adds the owner-requested website partner rate of CNY 88/hour. Both remain distinct and localized. Public catalog cards may prefetch their detail route on deliberate intent, bounded by the shared network/privacy guards. Every script-free blog preview extracts the completed theme from the streamed document before removing the streaming shell.

Functional-page entry feedback lasts 260ms, starts at readable opacity and has no stagger. Completed forms, contact details and prices must never disappear while an entry animation waits. Explicit product-story chunks retain their own full reveals and stagger.

Sign-in and registration links in public platform chrome and page content open one native modal dialog over the current page. Keep the URL, scroll and filters; refresh account state and server content after a successful login. An explicit protected-action return path remains local and respects the existing platform/admin boundary. Preserve native modified-click behavior and direct-link compatibility. Login and registration share keyboard-operable tabs, white/ink/lime controls and the existing original resource illustrations. The two paper motifs settle once on opening and shift slightly with the selected tab; the tab indicator moves in 240ms and panels respond in 180ms. Reduced motion removes spatial effects. The small artwork loads only when the dialog opens; registration code and configuration load only when selected. Preserve the server's actual registration availability, version-bound document reading, adult confirmation, agreement links and password requirements. Registration returns to sign-in within the same dialog with the email filled in and a truthful success message. The form supports password recovery and restores focus on close. Member-authored pages and admin-owned login surfaces remain outside this controller.

Dialog height follows the natural content through a 320ms interrupted Web Animations transition, capped to the visible viewport. A content ResizeObserver also covers lazy registration, error messages and document reading. Retarget from the displayed height during rapid tab changes; release observers and restore automatic height on dismissal. Reduced motion and viewport/keyboard resizing update immediately. Paper and brand transforms ease between tab states without loops or scaling form text.

The header's right side offers the owner's chat group, personal WeChat and appreciation cards. Below 1101px these share one compact contact entry; all three remain available as labelled tabs inside a native auto popover. The popover stays within the viewport, dismisses on outside click/Escape and closes on route changes. Only the selected original owner-supplied JPEG loads when opened. Keep QR pixels and printed validity information intact, with original-image and download links. Asset provenance is in [the contact image notes](public/contacts/README.md). Authored pages and admin surfaces retain their existing chrome boundaries.

An adjacent terminal-marked Vibe SSH button opens the owner's [Vibe SSH website](https://vibe-ssh.intmainjhy.cn/) in a new tab. Retain its accessible name in the compact icon form. Narrow phone and tablet headers keep the V mark and give the contact, project, repository and language controls room to remain reachable.

# Design System: IAVSE

## Four shared appearances · 2026-11-15

**Current default: daylight Sea breeze.** Its north star is “opening a fresh sheet of creative paper in daylight.” The original long-haired anime creator works at a coastal desk in morning light. Paper canvas `#F6FAFC`, white reading surfaces, blue ink `#203442`, secondary text `#536876`, sea-blue actions/focus `#236A89` with white labels, pale sea `#E3F2F6` and restrained apricot illustration highlights replace the earlier navy/sunset palette. Separators use `#D6E3E9`; input borders use the stronger `#7895A5`. Both server and client identify `anime` as light, regardless of a stale generic dark preference. Homepage text and header use dark ink over quiet light artwork; phones crop the upper artwork and use a light opaque fade behind copy. Functional routes share these light roles with static, veiled art. Original gallery screenshots retain their own colors, aspect ratios, masonry arrangement and transparent frosted controls. This paragraph supersedes older sunset and generic mist defaults below; the other three appearances keep their identities.

The active public UI offers Character tide (`fly`), Open IAVSE (`brand`), Sea breeze (`anime`) and Original IAVSE (`classic`). Sea breeze is the default for an absent or invalid preference. The original main-branch centered hero, two entry links, flowing mist and light/dark colors remain available as `classic`. Existing saved choices remain valid. The announcement strip is disabled by default and leaves no top spacer when disabled. Shared site roles and `HomeStyleProvider` control all platform routes; authored documents, member canvases and template previews retain their own colors. See [all-site style behavior](docs/home-style-switch.zh-CN.md).

This integration supersedes the earlier separate-background-branch and animated-header-lens notes below. Shared header navigation now uses native Next links with pending feedback and bounded intent/idle prefetch. Functional pages use static art or CSS mist; `brand` has no decorative background wordmark. Homepage scenes retain motion and per-style cleanup. The shared public header has no separate light/dark control; it restores the GitHub and AtomGit links on the right in every style, including phone layouts. Existing classic light/dark preferences remain compatible. The blog gallery reveals after two prepared previews while the remaining work continues through its bounded queue. See [performance validation](docs/navigation-performance-check.zh-CN.md).

## Overview

**Creative North Star: "White space, black controls, teal and blue mist"**

IAVSE pairs a white, spacious platform with black functional controls, licensed artistic headings, floating cards and drifting teal and pale blue mist. Teal is strongest at the left and blue at the right. Their translucent edges mix behind the central text. At 768px and above, the shared header carries the brand, a frosted navigation capsule, theme control, account and language. Phones use a single brand and settings row above the page and five navigation actions at the bottom. A travelling lens briefly enlarges the text beneath it. Teal and blue color the background. Primary actions, selected labels, icons and links use neutral ink.

This specification records the implemented **shared visual migration**, not a claim that every page was rewritten. [The landing stylesheet](src/app/iavse-landing.css) owns homepage variants; [application styles](src/app/iavse-application.css), [glass controls](src/app/glass-controls.css) and [platform shell placement](src/app/iavse-shell.css) carry the shared world through existing functional layouts. The older [base integration](src/app/iavse-system.css) and [host bridge](src/app/rbp-bridge.css) remain implementation support; their superseded blue-gray palette is not a second current design direction. [Platform coverage and mechanisms](docs/platform-ui.zh-CN.md) record the actual route and content boundaries. The retained local homepage brief holds its task-specific composition decisions.

The earlier application baseline retains its [RBP Portfolio attribution](docs/portfolio-frontend.md), pinned at `1581b9b8e5876f60e5eb844970747506980c4412`. The shared glass controls and analytic mist are independently authored public website code. The user-provided fluid-glass reference was read only; its MIT license includes Commons Clause restrictions and must not be called plain MIT. No reference source or model is included in this implementation. [PRODUCT.md](PRODUCT.md) owns business, permission and license boundaries. Authored bodies, blog themes, canvas content and third-party previews retain their appearance and rights.

**Key Characteristics:**

- White space, black functional controls and a diffuse overlap between teal and blue mist.
- Licensed ZCOOL XiaoWei headings, Cormorant wordmark and readable Geist body text.
- A frosted desktop navigation capsule and a five-action phone tab bar.
- Sliding glass selection with local text magnification and one accessible interactive label layer.
- Floating white cards, fine-pointer hover and bounded viewport entry within existing workflows.
- Explicit route, authored-content, accessibility and source/license boundaries.

## Colors

The light platform uses neutral ink and white surfaces. Teal and blue are the decorative background colors. The frontmatter owns the extracted values, including the small homepage/header variants used in the current CSS.

### Primary

- **Neutral Ink:** light-theme primary action fill, selected text, links and functional icons. Homepage and shared header ink variants reflect their actual scoped styles.
- **Neutral Focus:** visible keyboard focus for application, homepage and header contexts.
- **Success / Error:** existing semantic feedback roles, including dark variants. Destructive and feedback colors remain distinct from ordinary actions.

### Secondary

- **Mist Left / Right:** the static teal and blue cores. Mist Soft and Mist Right Soft are the translucent outer color stops of the two overlapping gradients. The WebGL shader mixes its own colors; control tokens do not recolor it automatically.
- **Glass High / Low:** the light capsule and lens use white alpha stops. In dark appearance, the header track uses neutral `rgb(32 32 38 / .5)` → `rgb(24 24 30 / .3)` stops; other switch tracks use white alpha (.055 → .02). Their separate brighter lens uses white alpha (.19 → .055), edge (.28) and inset highlight (.38), keeping the backdrop visible through the frosted layers. Complete gradients, blur and shadows live in the sidecar because those properties do not fit frontmatter component tokens.

### Neutral

- **Background / Muted / Border:** white card grounds, quiet neutral insets and fine separators.
- **Secondary / Subtle:** readable supporting copy and metadata.
- **Glass Track / Inactive / Selected:** a neutral translucent switch track, muted labels and black selected labels.
- **Dark roles:** functional pages, homepage cards and filters, and the shared header invert their neutral foreground and surface roles. The `home-dark-*`, `header-dark-*` and `glass-dark-*` frontmatter entries describe only scoped landing and glass-control roles; they do not replace the application palette. Homepage actions use its dark foreground over its dark surface; the header reuses the application dark foreground with its own translucent glass and panel roles. Dark switches use inactive labels (`#c7c3cd`), selected labels (`#f5f2f8`), hover white alpha (.065) and focus (`#e9e5ee`). Before a lens is ready, white alpha (.13) keeps the selected control visible.

**The Neutral Function Rule.** Use neutral ink for light-theme actions, selections, links and icons. Reserve teal and blue for decorative surfaces and use semantic colors for feedback.

**The Frosted Navigation Rule.** Apply translucent glass, blur and a fine edge to the central navigation capsule at widths of 768px and above, using its scoped light or dark roles. Keep the desktop and tablet header frame transparent, borderless and without a shadow; brand, account and language controls remain outside the capsule, with theme beside it.

**The Source Identity Rule.** Keep authored work and source previews recognizable and attributed. Fictional template fallbacks must remain labeled.

## Typography

**Display Font:** self-hosted ZCOOL XiaoWei (站酷小薇), declared as `IAVSE Display`, with Songti and serif fallbacks. **Wordmark Font:** self-hosted Cormorant Garamond, declared as `IAVSE Wordmark`, with Georgia and serif fallbacks. **Body Font:** self-hosted Geist, declared as `IAVSE Sans`, with system and CJK fallbacks. These aliases do not claim typeface authorship. Preserve the [ZCOOL XiaoWei](public/fonts/zcoolxiaowei-OFL.txt), [Cormorant Garamond](public/fonts/CormorantGaramond-OFL.txt) and [Geist](public/fonts/design-artifacts/voltagent/geist-OFL.txt) SIL OFL notices.

The homepage opens with a two-line title and balanced introductory text. The Chinese title scales from 35 to 48px, the English Cormorant title from 40 to 54px, and the Japanese serif title from 32 to 43px. At 767px and below, the respective ranges are 28–36px, 33–44px and 27–35px. The introduction uses 15px type on desktop and 14px on phones. The phone header wordmark occupies 26px at widths up to 767px.

Functional pages use the body and application heading roles. Catalog/workspace introductions use artistic headings (40px / 1.4), becoming (32px / 1.45) on mobile; operating section/card headings remain more compact. Directory introductions use (48px / 1.4), becoming (36px). Document reading text keeps its authored structure; the site-owned reader title uses (38px), becoming (31px), and its working measure is (72ch). Glass labels use (14px / 1.4), or compact (13px). Phone dock tabs use 11px labels with full localized accessible names. The lens measures the actual visible label boxes after resize and font loading. On phones, center page introductions and standalone actions within the available content width. Give asymmetric controls such as the community search button their own side column so they do not shift the title. List rows, input text and reading content retain their reading alignment.

**The Readable Hierarchy Rule.** Verify Chinese, English and Japanese at the real viewport width; local magnification must not replace readable base text or create duplicate accessible names.

## Layout

The opening section is at least one dynamic viewport high. The headline and introduction sit above a centered liquid-glass capsule with two links, Community (`/community`) and Resources (`/resources`). The group leaves room for the fixed header on short screens. Below it, the homepage follows **community feed → expandable resource selections → the featured author’s published homepage → footer and mission**. The earlier resource-sidebar/horizontal-space-card composition is historical. This is a homepage composition, not a requirement to turn operating pages into landing pages. At or below (767px), the community feed and the personal homepage preview each stack beneath their heading. Visitors can open any of the four resource categories in place.

The root runtime owns one persistent fixed header and one `GlassSwitch` across Home and eligible public routes, preserving the header and travelling lens during navigation. Home reserves 72px for the header above 1100px, 122px from 768px through 1100px, and 56px plus the top safe area on phones. Other public routes reserve 52px of extra tablet clearance and respect the phone safe area. The desktop and tablet capsule links to Home (`/`), Community, Resources, Blog spaces and About (`/about`); brand and account destinations remain real.

The homepage content width is capped at (1000px) with (40px) gutters, growing to (1080px) with (50px) gutters from (1500px). Its gutters become (24px) at or below (1000px), (20px) at or below (767px), and (16px) at or below (380px). The fixed header instead grows from (1120px) to (1240px) at (1500px); its gutters become (24px) from 768px through 900px. It sits 20px from the top at widths of 768px and above, and spans the top edge on phones. Above (1100px), equal flexible side columns around an automatic center column (`minmax(0,1fr) auto minmax(0,1fr)`) center the navigation/theme group independently of brand/account widths. From 768px through 1100px the navigation capsule and theme control occupy a second row. The phone header places the brand on the left and a More disclosure on the right. More contains appearance, language and About.

Functional page layouts stay task-oriented: the shared organic container uses (1240px) maximum width and (40px) insets, with route-specific catalog limits retained where present; mobile insets become (20px), then (16px) below (480px). Account settings use two columns and then one. Real login/registration forms use (480px / 560px) maximum widths and (34px) card padding, becoming (28px 22px) on mobile. The reader uses library/content/outline columns, hides the outline below (1100px), and stacks on mobile. Administration keeps its sidebar and (1440px) main maximum. Community keeps its mobile rail, search and compose workflow. Editor workspaces keep their toolbars and canvas controls. The 404 page uses the platform PublicFrame and a raised return-home card.

Route guards preserve authored blog pages, built-in showcase previews and resource-design preview pages. Administration receives the atmosphere and migrated site controls without a second public header. The blog editor workspace keeps its own working chrome and does not receive the public header or atmosphere. Only the narrow IAVSE return bar/footer on authored pages is platform chrome. The [coverage table](docs/platform-ui.zh-CN.md) defines these boundaries. Shared runtime no longer mounts the old Portfolio capsule, PageBackdrop or Lenis enhancer.

## Elevation & Depth

On the `background` branch, the atmosphere uses three apparent depths: pale distant veils, a soft middle body and slightly denser foreground folds. Three-scale value noise deforms the two sides with different phases; a stable central clearing keeps the text axis clean. Near mist follows the pointer slightly more than the far light, without shifting the clearing. The shared atmosphere still spans one visible viewport, fades in from 100px to 300px and fades out from 70% of its height. Time advances at `uTime * 0.17`. Dark opacity remains 0.24. Four translucent radial gradients retain the composition when WebGL is unavailable. This is procedural depth, not physical fluid or volumetric simulation. [Background behavior and parameters](docs/purple-landing-background.zh-CN.md). The study remains separate from `main` until explicitly merged.

White cards float on ambient shadows. Homepage rest uses (`0 14px 38px -10px rgb(32 32 35 / .10)`); fine-pointer hover lifts by (6px) over (260ms). Functional card rest uses (`0 14px 38px -16px rgb(65 43 92 / .16)`); resource/design/Skill cards lift by (4px) over (240ms), with their stronger hover shadow. Exact hover, control and dark shadows are in the sidecar. Homepage feature images scale to (1.025) over (350ms). Filled homepage actions lift (2px) over (180ms).

The desktop and tablet navigation capsule combines its scoped alpha gradient, blur (24px), saturation (1.12), fine edge and edge shadows in either appearance. Its transparent frame has no shared surface or shadow. Dark header backdrop brightness is bounded at (0.36) before its translucent fill and lens are composed, preserving neutral-label contrast when bright covers pass beneath the fixed capsule. Dark header theme, language and account control plates share that brightness guard with (18px) blur; their unsupported-blur fallback uses the header panel role. Other dark switch tracks use blur (16px), saturation (1.12) and a white alpha (.12) edge. The travelling lens uses blur (7px) in light appearance and (10px) in dark, saturation (1.1), a bright edge and a smaller shadow. Dark capsule depth is (`0 12px 36px -12px rgb(0 0 0 / .6), 0 1px 2px rgb(0 0 0 / .18), inset 0 1px 0 rgb(255 255 255 / .18)`); the independent dark lens uses (`0 5px 15px -4px rgb(0 0 0 / .4), inset 0 1px 1px rgb(255 255 255 / .38), inset 0 -1px 2px rgb(0 0 0 / .26)`). A selected control awaiting its lens uses (`0 2px 8px rgb(0 0 0 / .24)`). Both standard and WebKit backdrop-filter paths retain these layers; when neither is supported, dark switch tracks use (`#27272d`), header navigation uses its existing panel role and lenses use (`#414147`). GlassSwitch clips an inert duplicate-label layer, counter-translates its full track, then scales it locally around the moving lens center. Cubic ease-out travel accumulates approximately (390–540ms) of active animation-frame time, based on measured distance, starting at the first delivered frame and limiting each following interval to (50ms). Busy route work may extend wall-clock completion while preserving the visible journey. Magnification rises during travel to at most (1.15), then settles at (1). Observer or font notifications with unchanged destination geometry preserve the active journey; real geometry changes retarget it from the current visual position. This is native DOM magnification with glass styling, not physical optical refraction. The original controls retain their labels, hit areas and focus.

Homepage reveal, including its empty-state card, remains opacity (0 → 1), travel (24px → 0), duration (650ms), threshold (0.1), easing (`cubic-bezier(.22,1,.36,1)`) and (70ms) observer-batch staggering capped at (210ms). Existing functional reveal uses (12px), (550ms), threshold (0.12), root margin (`0px 0px -6% 0px`) and the same bounded stagger; delay restarts for each semantic group within an observer batch. The blog product story explicitly opts short readable chunks into this existing reveal through scope/group/item markers; the header, gallery, product captures and whole tall sections remain outside it. Authored content keeps its own motion. Retained template FadeIn uses (800ms) with controlled scroll entry; explicit mount FadeIn and ScaleUnblur keep their mount behavior. Homepage, functional and scroll FadeIn entries replay after the element fully leaves the physical viewport and re-enters in either scroll direction. Crossing an entry threshold or inset while still visible does not hide content or restart it. Keyboard focus reveals pending content immediately and keeps it readable while focus remains inside. Reduced motion cancels travel, zoom pulses, reveals and hover transforms and shows reveal content; unavailable observation or animation APIs keep content readable. The background is static under reduced motion. Hidden/offscreen backgrounds pause, and the switch settles geometry on visibility changes. WebGL failure/context loss leaves CSS mist; unsupported backdrop blur leaves an opaque readable glass fallback. Cleanup releases frames, observers, listeners and GPU resources.

## Shapes

Shared floating cards use (16px) corners, actions and inputs (12px), preview grounds (10px) and compact editor tools (8px). The central navigation capsule and switch remain fully rounded (999px); the desktop and tablet header frame has square, unpainted bounds. Account dropdowns use (18px), and language panels (14px). Homepage feed card padding is 18px 22px, reducing to 18px 20px at 1000px and 16px 18px at 380px. When a feed filter is empty, a writing prompt sits on a paper-style panel with a link to start a contribution. Functional card insets commonly use (22px / 24px / 28px) according to density; these differences preserve content and operating context. Avatars stay circular. Authored artboards, saved blocks and third-party preview clipping retain their own shapes.

## Components

### Shared header and real account identity

Use `IavseHeader` as the persistent frame described in Layout. At widths of 768px and above, use the transparent frame and central capsule. The original outlined V and licensed wordmark sit left; real `AuthNav` controls/avatar followed by the original `LanguageSwitcher` sit right. The capsule uses a 6px inset with a circular theme control beside it. The desktop frame uses padding of 8px 0 and the two-row tablet frame uses 6px 0. The phone header has an 18px backdrop blur where supported, with 44px brand and More hit areas. Login actions use neutral fill and contrast text in the current appearance; actual account and language panels use their own frosted surfaces. The footer no longer repeats language selection. Header focus uses a (2px) neutral outline with (4px) offset; switch focus remains inset. Homepage content focus uses (3px / 5px), while functional controls use (2px / 4px).

`ThemeToggle` reads the actual document color mode, writes both mode/preference and the existing one-year `site-color-mode` cookie, and keeps its accessible action label and pressed state in sync. It retains the public Portfolio circular View Transition contract (700ms), originating at the control; reduced motion or unsupported View Transitions apply the mode directly. Intent and generation guards preserve the latest activation even before an earlier transition commits. Its retained upstream attribution remains in the source and license notes.

### Sliding switch

The homepage introduction uses two equal-width links in a single capsule. Both destinations are unselected at rest. Hover, keyboard focus or a press reveals the lens over the target. It magnifies the label as it slides. Pressing dims and compresses the lens, which returns to its resting size on release. Reduced motion keeps the tonal feedback and skips the scale change. Activation follows the link with native keyboard and modifier-key behavior.

`GlassSwitch` also powers the central header capsule, homepage Discover/Work/Discussions filters, resource-type navigation and community All/Following navigation. Links keep real `href`, `aria-current`, modifier-key behavior and route truth; buttons keep `aria-pressed` and native disabled behavior. A brief link-intent lens response does not change `aria-current` before the route changes. The real value change clears that intent and its timer, so browser Back cannot revive an old click. Label copies are `aria-hidden`, inert and pointer-transparent. Measurements account for localized full/compact visible text, flex compression, resize and font loading. Unchanged destination geometry keeps an active animation running; changed geometry retargets from its current position. Without a ready lens, the selected control keeps a visible current-appearance fallback; reduced motion places the lens directly with no zoom pulse.

### Actions, inputs and cards

Light-theme functional primary actions use black fill and white text; secondary actions use white fill and black text. Dark functional pages use the corresponding neutral role inversion. Destructive actions retain semantic red. Standard actions and inputs have a (44px) minimum height and (12px) corners. Filled homepage actions have a 44px minimum height. Functional fields retain their labels, validation, focus and disabled states. White floating cards preserve the actual content, source imagery, metadata and destinations; hover and reveal decorate rather than rearrange the workflow.

### Truthful homepage content and resource discovery

The homepage server DTO includes up to four qualified public posts and three public projects from at most four discoverable public spaces. Discover shows the first work or post with available discussion content; Work and Discussions expose their bounded lists. Use actual authors and counts. Empty filters offer a writing prompt or a project prompt, and a failed feed request offers a retry. A missing project or post cover uses a decorative ground. Four native resource disclosures expose selected entries, their sources and their full category links. The personal-homepage section shows the featured author’s published design in a lazy-loaded, read-only preview. The author’s name and avatar share a link to the public homepage. When the featured space is unavailable, an empty state keeps the editor and directory within reach. The section links to the `/workspace/blog` editor and `/blogs` directory and explains manual publishing and article review. Resource links retain original source/license detail; neither styling nor examples imply endorsement or unrestricted reuse.

### Content, editor and source boundaries

Shared styling stops before authored bodies, blog themes, saved canvas blocks, artboards, rich text, React Flow viewports and third-party/template previews. Platform bars, toolbars and controls may migrate; member content and color swatches retain their values. Search, follow, publishing, moderation, account and permission behavior remain intact. Private Pro code, assets, prompts and credentials remain outside the public repository and build. The read-only reference analysis does not import its code/models or enlarge any license.

### Blog spaces and original homepage examples

The public `/blogs` opening restores the existing shared-camera CSS 3D gallery from the public implementation, with floating extruded page planes, drag-to-look and click-to-approach behavior. It sits over the shared teal and blue mist and retains the shared header with its centered frosted navigation capsule and external brand/account controls. Functional controls, author selection, links and focus use neutral roles. Route-owned `blog-gallery.css` restores the live gallery structure from public commit `894bf4b`; the existing camera geometry, bounded preview loader and visibility lifecycle remain in use. The plane's (8px) corners and inner radius of (8px minus its 1px border) belong to its preserved material geometry.

Only `publicSpaces(req)` supplies real members; their authored appearance and `/blog/:handle` destination retain authority. The stage is bounded to (12) spaces, while a native expandable list beside Reset view exposes all public members and clearly labeled **“原创主页示例 · 虚构人物”** examples. Its scrollable panel is anchored to the whole toolbar, uses two columns on desktop and one on mobile, and stays available under reduced motion. Escape closes the list and returns focus to its summary; list arrow keys retain native behavior rather than moving the camera. Query-free `/blogs/showcase/:handle` and `?embed=gallery` render the same original homepage example. Explicit `?template=builtin` remains the separate editor-template entry point. Preserve gallery keyboard selection and Escape return, mobile touch scrolling, two outstanding preview admissions, hidden/offscreen pauses and truthful empty states. No fictional example represents member activity or a real résumé.

The gallery's down arrow targets `#blog-space-product`. The locale-only [BlogProductShowcase](src/components/BlogProductShowcase.tsx) below it follows the same bright coastal studio as the approved default hero. Its centered introduction leads into a full-width writing illustration, a real canvas-editor capture, the corresponding public-homepage capture, content roles, three publishing steps, discovery settings, two native FAQ disclosures and real editor/guide actions. The old miniature drawn interface is removed. Captures use a fresh temporary installation and the repository's public default profile, never a copy of the user's database or private drafts. Their adjacent provenance records dimensions and capture conditions. A real (640 × 620) editor capture replaces the full desktop capture at and below (600px) so layer controls stay recognizable. Image pixels and template attributions remain unchanged.

The home and blog stories use a (1280px) maximum width, generous editorial headings, long-form spacing and simple rules instead of repeated feature cards. Homepage order is the retained hero, centered introduction, four always-visible resource category links and three actual template covers, illustrated community with truthful public/empty/error states, published author preview, FAQ and footer. The safe published-page iframe retains its original author styles. Phone layouts follow DOM order and use full-width, proportionally scaled images. Blog editing features become single-column at (420px); content roles use two columns on phones after the published result, and publishing steps stack at (700px); the home community at (900px). The homepage default anime headline is the canonical naming sentence “Insight through AI. Vigilance for Opportunity. Seize to Evolve.” and its main CTA is (#151515), with a black hover. Other hero designs retain their copy and actions.

Two original companion illustrations are under `public/media/product-story`, with (1536px) desktop and (960px) responsive WebP sizes and source records. All lower-story images are lazy and dimensioned. Semantic color roles remain theme-aware across four styles; generated art, screenshots, authored pages and template previews are never globally recolored. [ProductStoryMotion](src/components/ProductStoryMotion.tsx) loads GSAP/ScrollTrigger only near the story on desktop with normal motion preferences. Short home text groups enter with (22px), (.65s) and `power2.out`; illustration framing opens from a (5% / 4%) inset to full width as it moves from (88%) to (20%) of the viewport. No pinning, scroll interception or continuous background animation is added. Mobile and reduced-motion views are static. Appearance changes update semantic colors without restarting the lower-story entrance controller. Keyboard focus completes pending entrances. Media/context cleanup removes transforms, clip paths, observers and listeners on route or preference changes. Blog text continues to use the existing focus-recoverable application reveal, separately from the illustration framing.

## Do's and Don'ts

- Do use white space, neutral black controls and teal and blue mist across platform-owned surfaces.
- Do use the frosted navigation capsule above the phone breakpoint. On phones, pair the brand and More disclosure with a fixed five-action bottom bar.
- Do let the two sides blend behind the content, with top clearance and gentle mouse or touch response.
- Do preserve each route's working layout and avoid duplicate public headers in administration or the blog editor.
- Do verify Chinese, English and Japanese, compact labels and full accessible names, focus, both appearances, reduced motion and static fallbacks.
- Do retain actual public content, useful empty states, labeled fictional examples and original source/license details.
- Don't describe shared visual migration as a rewrite or full visual acceptance of every page.
- Keep functional controls neutral and confine the frosted navigation surface to the capsule.
- Don't turn soft mist into mandatory high-contrast ribbons or one-sided color.
- Don't style authored bodies, artboards, color swatches or third-party previews as platform UI.
- Don't expose duplicate interactive labels, invent activity or simulate real account state.
- Don't call DOM label magnification physical refraction, copy reference code/models, or call MIT plus Commons Clause plain MIT.
- Don't import private Pro materials, revive the cancelled Cloudlight migration, expand a license or claim authorship of licensed fonts.

### Community timeline and mobile dock

The community uses a compact timeline with divided post rows. Desktop retains the glass feed switch and persistent search. Phones use underlined feed tabs and a search disclosure for keywords and categories. At widths up to 767px, Home, Community, Resources, Blogs and Me share one fixed bottom bar across the public platform. The dock reserves 64px plus the bottom safe area. Me opens an account sheet with sign-in return paths for visitors and role-appropriate account actions for members. See [the current platform implementation](docs/platform-ui.zh-CN.md#社区信息流与手机底栏) and [community styles](src/app/community-timeline.css).


## Product explanation and directory controls — 2026-11-13

Homepage flow: full-height centered opening → three product-capability cards → community → four resource categories → the bound site's publicly discoverable author homepage → native getting-started FAQ → footer. Use existing hand-drawn category images, real destinations and matching Chinese/English/Japanese copy. Keep descriptions short within each card; expanded product depth comes from separate sections, not one wall of text. Cards use the theme surface token in both appearances and share repeat reveals and reduced-motion behavior.

`DirectoryFacet` is the shared always-visible filter group for UI designs, documents, Skills, websites/tools and public community categories (updated 2026-11-15). Show the existing choices and counts directly, grouped by dimension; selected links/buttons retain `aria-current`/`aria-pressed` and a soft fill. Choices wrap on phones with 44px targets and never require opening a menu. The design directory's extra filters are always rendered; community categories remain visible even when its mobile search input is closed. Resource directory search controls are removed on UI design, docs, Skills and websites/tools. Preserve category/filter choices, favorites, sort, source values and existing query deep-link compatibility. Community retains its own search. `ResourceTabs` uses direct Next links with no outer border, fill, shadow or magnification layer; only the current section is highlighted. Rules stay inside the existing `rbp` layer and respect authored-content boundaries. This replaces the earlier compact menu pattern and its positioning/close listeners.

The public announcement strip is opaque black, with a monochrome sketch accent, marquee, pause, close and reduced-motion fallback. It has no blur or glass gradient and does not render in administration. The header retains the GitHub/AtomGit repository links. About's six graphite illustrations live with their provenance in `public/illustrations/about`; its expanded introduction uses a soft fade at the collapsed boundary. Footer registration information comes from the shared site implementation, not invented example text.

Current behavior and outstanding delivery boundaries: [development status](docs/development-status.zh-CN.md). Dated captures are evidence of their capture date, not an automatic statement of the current tree.
