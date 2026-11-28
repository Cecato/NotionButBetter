# NotionButBetter visual overhaul

Branch `feature/notion-visual-overhaul`. Baseline `a19e479`. References reviewed on 27 November 2026. The comparison covers workspace and editing conventions. The new palette, logo treatment and visual rhythm belong to NotionButBetter.

## References

- The current public help center shows the sidebar, page hierarchy, breadcrumbs and collaboration controls. The navigation guide explains resize, collapse and hover actions. [Workspace overview](https://www.notion.com/help/intro-to-workspaces) · [Sidebar navigation](https://www.notion.com/help/navigate-with-the-sidebar)
- The official database screenshot shows low-contrast table lines, compact view controls and soft property chips. [Database views](https://www.notion.com/help/views-filters-and-sorts) · [Screenshot](https://images.ctfassets.net/spoqsaf9291f/2KRCKUbMb1AYfqJUWafwSr/03dfbdd1149dfbc3525543d373925722/Group_158.png)
- The official block-design article shows a lightweight command popup anchored at the editor. This older image supplements the current workspace guide. [Block design](https://www.notion.com/blog/data-model-behind-notion)
- A recent third-party screenshot shows the separation of charcoal navigation, canvas and elevated surfaces in dark mode. The current help center confirms independent light, dark and system appearance settings. [Dark workspace reference](https://infosia.fr/notion-avis/) · [Appearance preferences](https://www.notion.com/help/account-settings)
- Notion exposes participants and access in the share control. NotionButBetter uses the corresponding presentation for its existing project-wide owner and editor roles. [Sharing and permissions](https://www.notion.com/help/sharing-and-permissions)

The references were public documents and screenshots. The interactive browser host was unavailable and the standalone browser capture timed out, so hover, sign-in and private workspace states in the reference product were assessed from public material. The NotionButBetter captures come from the running packaged Windows application.

## Comparison and changes

| Area | Baseline observation | Redesign |
| --- | --- | --- |
| Workspace | Broad editing column and a continuous toolbar divider | Calm canvas, 46 px toolbar, breadcrumb truncation, centered 720 px default writing column and independent wide layouts |
| Sidebar and tree | 280 px default sidebar, members before pages, mouse-only page controls | 252 px default sidebar, page navigation first, keyboard-focusable tree controls, stable row geometry, contextual actions and a lightweight connection entry |
| Editor | Tighter page header, a single block handle and an unfiltered slash list | Clear heading ladder, consistent text rhythm, contextual add and drag controls, searchable block list and keyboard selection. Block movement calls the existing stable-ID operation |
| Menus and dialogs | Uneven spacing, minimal keyboard behavior | Shared overlay tokens, first-item menu focus, arrow navigation, outside click and Escape, active modal focus containment and focus return |
| Projects | Stacked profile, create, join and file cards | Workspace rail, recent project ordering, compact create/join forms and a disclosed import/recovery area |
| Settings | Long, stacked cards | Category navigation with separate profile, appearance, language, behavior, project file and advanced panels |
| Sharing and P2P | Protocol details shown before the member list | Member rows and invites first, diagnostics disclosure with protocol, transfers and pending changes, and visible error indications |
| Tasks and databases | Heavy view switcher, boxed groups and mixed icon vocabulary | Lucide controls, lower-contrast task columns and table lines, compact view selectors and consistent chips |
| Color and focus | Flat white/charcoal surfaces and isolated color rules | Warm paper and forest-tinted charcoal palettes, softer overlay treatment and consistent keyboard focus. Motion follows the system's reduced-motion preference |

`src/tokens.css` defines the palette, type, spacing, component dimensions and layer order. `src/surfaces.css` applies them over existing component layout rules. The existing `config.json` overrides still set the same custom properties. The new sidebar width, document width and accent only affect profiles using the defaults. User-managed sizes and custom CSS keep their existing behavior.

## Before and after

The same test project and fixture text were captured in both themes.

| Theme | Before | After |
| --- | --- | --- |
| Light editor, 1280 × 720 | [Before](docs/visual/editor-light-before.png) | [After](docs/visual/editor-light-after.png) |
| Dark editor, 1280 × 720 | [Before](docs/visual/editor-dark-before.png) | [After](docs/visual/editor-dark-after.png) |
| Project entry, light | [Before](docs/visual/home-before.png) | [After](docs/visual/home-after.png) |

In the baseline, the writing column measured 851 px at 1280 and 990 px at 1920 and 2560. The refreshed column measures 720 px at each tested width. The default sidebar changed from 280 to 252 px. These are measurements of NotionButBetter, using CSS viewport pixels.

The first iteration also exposed an overly wide invite form, a wrapped member name and too much space before the first text heading. The final layout groups the invite duration and action, keeps the member name on a usable line, and inherits heading spacing from the document rhythm.

## Remaining differences and technical constraints

The layout retains native Windows window controls, personalized emoji page icons, an independent color system and a local project launcher. The existing collaborative text model remains the editing substrate. The redesigned UI maps to project invitations and P2P diagnostics, so its sharing model differs from Notion's account-level and per-page controls. Native selects, dialogs and OS-managed tooltips can look different across Windows versions. Native input and reduced-motion settings remain available.

The Electron boundary, Yjs document model, protocol, discovery, authorization, persistence, backup and packaging code were held at baseline. The regression harness uses Chrome DevTools Protocol only against disposable test windows. Target sizes are renderer viewports inside Electron.

## Reproducing the checks

Run `npm test` for the project suite. Build Windows targets with `npm run dist` or use `npm run dist:dir` for a quicker unpacked visual iteration.

```powershell
node scripts/visual-check.cjs dist/win-unpacked/NotionButBetter.exe dist/visual/after after
```

The script captures the editor at 1280 × 720, 1920 × 1080 and 2560 × 1440 in both themes. It also captures the launcher, settings, invite panel, task views and editor command palette at 1280 × 720. It checks viewport overflow, dialog dismissal, slash conversion preserving block identity, drag reordering, task creation, switching task views and toggling the sidebar. Full captures and measured geometry are written to the indicated output directory.


Additional captures show the [slash command menu](docs/visual/commands-after.png), [task board](docs/visual/board-after.png), [settings](docs/visual/settings-after.png) and [sharing panel](docs/visual/sharing-after.png).

## Validation results and local build

| Check | Result |
| --- | --- |
| Existing Node suite | 17 passed, including the existing three-peer collaboration, authorization and persistence checks |
| Electron visual regression | Six viewport and theme combinations passed with no horizontal overflow. The app produced 17 screenshots plus geometry in `dist/visual/final-captures` |
| Interaction regression | Slash conversion and drag retained the existing block ID. Modal dismissal, sidebar toggling, task creation and list switching passed |
| Windows packaging | NSIS, portable and unpacked targets built successfully. All three executables matched the SHA-256 manifest |
| Packaged smoke test | Unpacked and portable launch, NSIS install and uninstall, restricted renderer bridge, and project creation and reopening after uninstall passed with a disposable Windows test profile |

The local binaries are in `dist/visual/final`. The installer is `NotionButBetter-Setup-2.0.0-beta.2.exe`, the portable application is `NotionButBetter-Portable-2.0.0-beta.2.exe`, and the unpacked entry point is `win-unpacked/NotionButBetter.exe`. Keep the unpacked folder together. The binaries are unsigned. The build reused the existing packaging configuration with local output and compression overrides. `SHA256SUMS.txt` records the generated file hashes.
