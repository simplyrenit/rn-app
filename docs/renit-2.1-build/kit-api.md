# Renit 2.1 kit: component API (ENG-426)

This is the shared contract for the ENG-426 group builders and the flow stories ENG-427..439. The foundation commit sets these props. A group builder may add props, but must not rename or remove any. Kit references are in `figma/00/<id>.png|json`; every number comes from the JSON.

Import from the barrel (`@/components/core`). The exception is `booking/parts.tsx`, which imports by path because tests mock the barrel.

## Foundation (implemented)

### Tokens (`src/lib/design-tokens.ts`, mirrored in `tailwind.config.js`)

| Kit variable | Token (`useTheme().color`) | Tailwind |
|---|---|---|
| brand/primary #635BE8 | `brand` (fill), `brandText` (text) | `bg-brand`, `text-brand-text-{light,dark}` |
| brand/tint #EDEDFC | `brandPanel` | `bg-brand-panel-*` |
| brand/tint-strong #CAC8F7 | `brandPanelLine` | `border-brand-panel-line-*` |
| border/default #E6E6E6 | `line` | `border-line-*` |
| surface/muted #F2F2F2 | `surfaceMuted` (new). `surfaceRaised` #F5F5F5 is kept for legacy screens. | `bg-surface-muted-*` |
| text primary / secondary / tertiary | `text` / `textBody` (70%) / `textDim` (60%). `placeholder` is 60%. | `text-text-*`, `text-text-body-*`, `text-text-dim-*` |
| status success / warning / danger / info: text · bg | `success`·`successWash`, `warning`·`warningWash`, `danger`·`dangerWash`, `info`·`infoWash` | `text-success-*`, `bg-success-wash-*`, … |
| status/danger/strong #D92D20 | `dangerStrong` (new) | `text-danger-strong-*` |

Other tokens:
- **Type scale** (`fontSize`/`lineHeight`): xs 12/16, sm 14/20, md 16/24, base 18/24, lg 20/28. xl, 2xl and 3xl are unchanged, for legacy screens only.
- **Radius:** `button` 12, `buttonPrimary` 11 (new), `input` 12, `sheet` 24, `card` 16 (unchanged).
- **Density:** `row` 56, `chip` 40. A two-line List row is 72, which is in the List row JSON, not in a token.
- **`buttonShadow.light|dark`:** the kit's ring of #0000000A at 0/0, blur 4, spread 2. iOS only; dark has none.

### `Text` (`core/text.tsx`)

- **Weights:** `fontWeight` `font-normal|font-medium|font-semibold|font-bold` → Regular / Medium / SemiBold / Bold faces. `font-light` → Regular.
- **Roles (`role`):**

  | Role | Style |
  |---|---|
  | `screenTitle` | 20/28 Bold |
  | `sectionTitle` | 18/24 Bold |
  | `groupHeader` | 14/20 SemiBold, 60%, sentence case |
  | `fieldLabel` | 14/20 SemiBold, 100% |
  | `fieldHint` | 12/16 Regular, 60% |

- **Leading:** `lineHeight` prop > `fontSize` prop > role > className `text-*` > base 24.
- **Testing:** `resolveTextMetrics()` is exported for tests.

### `Button` (`core/button.tsx`)

Props are unchanged, plus `tone?: "tonal" | "brand" | "muted" | "neutral"`. `resolveButtonStyle()` is exported for tests.

Every height below is a `minHeight` with no vertical padding: a one-line label at the default text size draws exactly that box, and a large accessibility text size or a two-line label grows it.

| Kit instance (frame) | Use | Box | Label |
|---|---|---|---|
| Primary (Bottom bar, Sheet footer) | `<Button>` | 52 high, r11, #635BE8 | 16/24 SemiBold white |
| Primary compact (Empty state with no other fill) | `size="compact"` | 44 | 14/20 SemiBold white |
| Primary disabled | `disabled` | #CAC8F7 (dark #292929) | white (dark `textDim`, so it does not read as live) |
| Secondary (Bottom bar Secondary+Primary) | `variant="outline"` | 52, r12, white, 1px #CAC8F7, ring | 14/21 SemiBold purple |
| Secondary tonal (Empty state Action) | `variant="outline" tone="tonal" size="compact"` | 44, r12, #EDEDFC, ring, padding 20 | 14/20 SemiBold purple |
| Secondary neutral (request card, sign-in, owner profile; ENG-427) | `variant="outline" tone="neutral"` | 52 (44 compact), r12, white, 1px #E6E6E6, ring | 14/20 SemiBold black |
| Text link (Bottom bar CTA+Text "Not now") | `variant="ghost"` | 44 high whatever the `size`, no box, no padding | 14/21 **Bold** purple |
| Cancel (Sheet · Confirm destructive) | `variant="ghost" tone="muted"` | as above | 14/21 Bold, 70% black |
| Destructive | `variant="warning"` | 52 (44 compact), r12, white, 1px #E6E6E6, ring. `ConfirmSheet` passes `minHeight: 56` for Sheet · Confirm destructive (2110:30387); elsewhere it sits beside a 52 Secondary | 14/21 Bold #D92D20 |
| Any non-primary, disabled | `disabled` | box unchanged | `textDim` |

Two kit links are not the Text button, so build them as plain text, not with `Button`:
- The Sheet footer "Secondary link" is SemiBold 14/20, hugging (about 20 high).
- Section header "See all" is SemiBold 14/20.

`useButtonLabelColor(variant?, tone?)` returns the label colour above. Inside a `Button` it returns the live (disabled-aware) colour.

## New components (stubs in the foundation commit; the group builders write the bodies)

| Component | File | Owner | Kit node | Props |
|---|---|---|---|---|
| `BottomBar` | `core/bottom-bar.tsx` | A | 2071:14467, CTA+Text 2109:30149 | see below |
| `SheetHeader` | `core/sheet-header.tsx` | A | 2071:14471 | `title?: string`, `onClose?: () => void` (shows the close X), `grabber?: boolean` (default true) |
| `SheetFooter` | `core/sheet-footer.tsx` | A | 2071:14481, example 2071:14501 | `primary: BarAction`, `secondary?: BarAction` (text link **below** the primary) |
| `ListRow` | `core/list-row.tsx` | B | 2073:14364 | see below |
| `StatusPill` | `core/status-pill.tsx` | B | 2073:14380 | `label: string`, `tone: StatusTone`, `icon?: ReactNode` (ENG-459) |
| `Chip` | `core/chip.tsx` | B | 2073:14388 | `label: string`, `selected?: boolean`, `onPress?: () => void`, `leading?: ReactNode` |
| `StepProgress` | `core/step-progress.tsx` | C | 2074:14448 | `step: number` (1-based), `total: number`, `label?: string` (default "Step N of M"), `showLabel?: boolean` (default true), `fill?: number` (0..total, partial fill per segment), `gap?: number` (default 4; fill drawn r2, ENG-428) |
| `MapPlaceholder` | `core/map-placeholder.tsx` | C | 2100:29942 | `style?: StyleProp<ViewStyle>` (fills the box it is given) |

Shared types:
- `BarAction = { label: string; onPress: () => void; disabled?: boolean; loading?: boolean; accessibilityLabel?: string; haptic?: boolean }` (`haptic` ENG-435, primary only), exported from `bottom-bar.tsx`.
- `StatusTone = "neutral" | "success" | "warning" | "danger" | "info"`. There is no brand tone; the fix pass removed it.
- `ListRowIcon`: a heroicons component type.

`BottomBar` props:
- `layout?: "summary-cta" | "full-cta" | "secondary-primary" | "cta-text"` (default `full-cta`).
- `primary?: BarAction`.
- `secondary?: BarAction`: the outline button on the left in `secondary-primary`; the text link below the primary in `cta-text`.
- `value?`, `unit?`, `subLine?`: strings, for `summary-cta`.
- `children?: ReactNode`: legacy passthrough for `booking/parts` `BottomBar`. It renders in the content strip in place of a layout.
- `style?`.
- `note?: string` (ENG-429): `summary-cta` with no `primary` draws this 14/20 note at 60%, right-aligned in the primary's place and 4 below the row's centre line ("Not taking bookings right now", 31pt from the strip's top in 04 2089:22597).
- `BarAction.labelSize?: "compact"` (ENG-429): the primary's 14/20 label in the bar's 52 box with no side padding, for a half-width primary whose 16/24 label would wrap ("Book for the morning", 142pt at x11 in 164, 04 2089:23201; "Continue with self pickup", 2089:28473).
- `secondary-primary` (ENG-429): both buttons are explicit equal halves (`flexGrow 1, flexShrink 1, flexBasis 0`) with no side padding, as the kit's Secondary+Primary draws them (2071:14449, both p0). Before, a label wider than its half ("✓ In cart · View", 2089:23201) took width from the other button. DevKit re-diffed: iOS 0.30%, emulator 0.49%.

`ListRow` props:
- `label: string`.
- `subLabel?: string`: makes the row the 72-high two-line size.
- `value?: string`.
- `leadingIcon?: ListRowIcon`.
- `chevron?: boolean` (default true).
- `tone?: "default" | "danger"`: `danger` uses `dangerStrong` on the label and icon.
- `onPress?`, `accessibilityLabel?` (defaults to `label`).

## Group B (implemented)

Props added; nothing renamed or removed.

- **`StatusPill`:**
  - Added `style?: StyleProp<ViewStyle>`, for placement only.
  - The pill sets no `alignSelf`, because in a row with `alignItems: "center"` that would pin it to the top. A column parent passes `{ alignSelf: "flex-start" }`.
  - Added the export `statusPillColors(tone, color)`, which returns `{ fg, bg }` for tests.
  - Neutral is `surfaceMuted` with `textBody`.
- **`SectionHeader`:**
  - Added `onSeeAll?: () => void` and `seeAllLabel?: string` (default "See all"). This is the kit link, 14/20 SemiBold `brandText`, plain text with a 12pt hitSlop.
  - `accessory`, `subtitle`, `gutter` and `flush` are kept.
  - The title is `role="sectionTitle"`, one line.
- **`ListRow`:** API as above.
  - It has no fill. The kit's #FFFFFF is the light canvas; in dark mode a `surface` fill would band on the #000 canvas. A DevKit slot that diffs it needs a white backing.
  - `minHeight` is 56/72 with no vertical padding.
- **`ProfileRow`:** same props, drawn by `ListRow`.
  - `ProfileSection` keeps its Body Bold header. The kit's `groupHeader` is left for the Profile story.
- **`Card`:**
  - It always draws the kit Listing card. `tile` is kept but does nothing.
  - Added the export `LISTING_IMAGE = { aspectRatio: 162/176, radius: 8 }`, which `MyProductCard` also uses.
  - The delivery or distance line takes the location slot (12/16 at 60%) below the price.
  - The Verified chip stays on the photo, bottom-left.
- **`FavouriteButton`:**
  - `tile` now draws the kit heart: a 32 disc of #FFFFFFEB with a 0/1 blur-3 shadow of #0000002E (Android uses `elevation: 1`) in a 44 box, holding a black 24 outline heart at stroke 1.5. It looks the same in both themes.
  - The saved heart keeps `darkColors.danger`. (Superseded for `tile` by ENG-427 D4: brand purple; see below.)

## ENG-428 additions

- **`RingSpinner`** (`core/ring-spinner.tsx`, import by path): `{ size = 40, spinning = true }`. A full `brandPanel` track plus a 270° `brand` arc (12 to 9 o'clock), stroke `size × 0.08`, native-driver rotation; `spinning={false}` draws the still pose for fixtures. From 02/2089:28209.

## ENG-435 additions

- **`Stepper`** (`core/stepper.tsx`, import by path) gains `compact?: boolean`: a 32 disc, white fill, 1pt `brandPanelLine` stroke, with `hitSlop` 6 so the touch target stays 44. The default (50, `inputLine`) is unchanged for `shop/quick-block.tsx` and `rental-delivery.tsx`. From 01/2083:14692 "Minimum rental" (One day less / One day more); used by `post/plan-pricing.tsx`. Proven by a box diff of that row: `diffs/ios/2083-14692.stepper` 0.51%, `diffs/android/2083-14692.stepper` 0.56%.
- **`BarAction`** (`core/bottom-bar.tsx`) gains `haptic?: boolean`, passed to the primary `Button` (default on). Not visual, so no frame: list-flow `preview.tsx` sets `false` because its submit already gives the commit haptic, as the old `Button haptic={false}` did.

## Group C (implemented)

`StepProgress` and `MapPlaceholder` keep the props above unchanged. Added optional props, and changes to existing APIs:

- **`EmptyState`** (`core/empty-state.tsx`)
  - Added `actionTone?: "tonal" | "primary"`, default `tonal`. It draws the kit Secondary tonal 44; use `primary` (compact 44) on a screen with no other filled button.
  - The icon element is cloned at size 32, whatever size the call site passes; its colour is the caller's.
  - `compact` is accepted but no longer changes anything, because the kit pads 24 top and bottom.
- **`MoneyLine`** (`booking/parts.tsx`)
  - Added `total?: boolean`: the kit Total row, 16 Bold on both sides, a hairline above and 12 padding.
  - `bold` keeps its meaning (the same 16 Bold type) but draws **no** hairline, because its screens draw their own divider.
- **`Notice`** (`booking/parts.tsx`)
  - Props are unchanged. `tone="brand"` draws as `info`.
  - With no `icon`, the glyph follows the tone: info ⓘ, warning and danger ⚠, success ✓.
  - The kit's Link node is hidden in every tone, so it is not built.
  - `tone="neutral"` (ENG-429, 04 2089:22597 "Not taking bookings (neutral notice)"): `surfaceMuted` card, glyph at 70% (`textBody`), info glyph.
- **`Pill`** (`booking/parts.tsx`) is now `<StatusPill>`, with `brand` falling back to `info`.
- **`BottomBar`** (`booking/parts.tsx`) is now `<BottomBar>` from `core/bottom-bar` in children mode.
- **`TextField`** (`core/field.tsx`)
  - Props are unchanged, except the opt-in `grow` (ENG-459) below.
  - `grow` (with `multiline`, controlled `value`; proven by 2083:14692, 2168:31080, 2168:31313, Review's Usage tips): the field starts at the one-line 48 and grows with its text up to five lines (48 + 4 × 20.16), then scrolls. A line is 20.16 × the system text size (`useWindowDimensions().fontScale`; font scaling stays on), so at a large text size the one-line box grows past 48 instead of cutting the line off; at 1 it is the frames' 48, and it never drops below 48. The height is set from the line count that `onContentSizeChange` reports (Android's content size includes the padding, iOS's does not), not from the input's own sizing: Android measures an empty multiline input 56 high. Vertical padding (48 − 2 − 20.16) / 2 = 12.92 puts a top-aligned 20.16 line (16pt Plus Jakarta's natural line, hhea 1038 + 222) where the frame's centred 24 line at y 12 sits; Android gets `includeFontPadding: false` for the same line. The empty placeholder is drawn as one ellipsised 16/24 line at x 17, y 12 (the frame truncates it), because a multiline input's own placeholder wraps and sizes the field to two lines; the input keeps it as `accessibilityHint`. The five-line cap is not in any frame. Off by default, so every other field is unchanged.
  - `hint` now renders **under** the input, as the kit's Helper does, and the error replaces it.
  - `FieldLabel hint=` still renders under the label, for group labels.
- **`FieldFrame` and `useFieldSurfaceStyle({ frame })`** are kept but are no-ops. Every field is now the kit box: 48 high, padding 16, r12, a `line` border, 1.5 purple on focus, and `dangerStrong` on error.

## Group A (implemented)

Props added; nothing renamed or removed.

- **Tab bar** (`navigation/nav.tsx` MainTabs):
  - `TAB_BAR_CONTENT_HEIGHT` is the literal 81 (it was derived from `lineHeight.sm` and drifted to 80). The bar is 81 + 1 hairline + `insets.bottom`: the kit strokes the hairline OUTSIDE the 81, an RN border sits inside. Padding 18.5 above and below 24 icon + 4 + 16 label.
  - Custom `tabBarLabel`: 12/16, SemiBold `brandText` when focused, Medium `textDim` otherwise, `allowFontScaling={false}`.
  - Icons: active tint `brandText`, inactive `textDim`. Home/Saved/Profile solid heroicons when active; Post `PlusSquareIconSolid` and Rentals `ClipboardDocumentIconSolid` (new, `src/icons/`) drawn from 2110:30274 / 2110:30278, knockout = `canvas`. Rentals inactive is heroicons outline `ClipboardDocumentIcon` (was a calendar).
- **`SubpageHeader`** (kit Top bar):
  - Added `variant?: "back-title" | "tab-title" | "back-only"` (default `back-title`) and `trailing?: ReactNode`. `title` is now optional (ignored by `back-only`).
  - 56 high, left-aligned title at x72 (back-title 18/24 Bold) or on the 24 gutter (tab-title 20/28 Bold), one line, truncating. No fill (the kit's white is the canvas the screens already paint).
- **`BottomBar`**: API as above. Strip padding 16/24, `paddingBottom` 16 + `insets.bottom` (16 with the iOS keyboard up); `cta-text` 4 + inset with a 4 gap (drawn as `full-cta` when `secondary` is missing). `children` mode is a column with gap 8 and the same insets.
- **`SheetHeader`**: API as above; `grabber` default stays true (it draws the 21pt grabber row and the sheet's top radius, for standalone/DevKit use). Inside `CustomBottomSheetModal`, pass `grabber={false}`: gorhom draws the handle. The title row is `minHeight` 44, so a long title wraps. Close X is heroicons outline `XMarkIcon` 24 at `textDim`, 10pt hitSlop.
- **`SheetFooter`**: API as above. The secondary link is plain SemiBold 14/20 `brandText` text (12pt hitSlop), not `Button`. `paddingBottom` 16 + `insets.bottom`.
  - (ENG-433) Added `tone?: "default" | "danger"`; the default is unchanged. `danger` draws the primary as the kit Destructive (`variant="warning"`: red label on the neutral box) and the link in `textBody` (70% black). Proven by 2094:24597 ("Cancel the whole booking" over "Keep it"), diffed 0.66% iOS / 1.62% Android.
- **`CustomBottomSheetModal`**: every sheet now gets the kit grabber (44×5 `line`, 8 above and below, r24 top). `frame` now only selects the 60% scrim (dark mode only since ENG-427 D1; light is 40% on every sheet, see below). With the keyboard up (ENG-438), a numeric snap keeps its height and makes room for the keyboard (iOS: grows by keyboard − inset and pads its scroll content by the same; Android: capped to the room above the keyboard) instead of being scaled by 0.9; percentage snaps still go to 90%.
- **`ConfirmSheet`**: props as before, plus (ENG-438) `onDismiss`, `onReady(height)` and `error`. Draws 2110:30387: `SheetHeader` (no X), body 14/20 `textBody`, actions column (padding 16/24/4, gap 4) with `warning` (danger, `minHeight` 56 passed by the sheet) or `primary` (default) full width and `ghost tone="muted"` Cancel below. Snap height from the measured title and body lines (`confirmSheetHeight`; 285 + inset before they are measured), handed to `onReady(height)`; an error that appears keeps the last measured height until its lines are in.

## ENG-427 (implemented)

Props added; nothing renamed or removed.

- **`Chip`**: optional passthroughs, no visual change:
  - `onLayout?: (event: LayoutChangeEvent) => void` (the results rail scrolls the chosen chip into view);
  - `accessibilityRole?` (default `"button"`), `accessibilityLabel?`, `accessibilityHint?`;
  - `accessibilityState?`: replaces the default `{ selected }` (the rail's radios and the spec checkboxes pass `{ checked }`);
  - `hitSlop?: Insets`: the chip is 40 high, so callers pass 2 top and bottom for a 44pt target.
  - Chip has no haptic; a caller that wants one wraps `onPress` with `selectionFeedback()`.
- **Look changes to kit components (frames proved them wrong; every story's call sites see them):**
  - `Card`: the "Delivery" word's fee is green with the word (2089:31917), and the Verified chip sits 8/8 from the photo's corner (was 6/6).
  - `VerifiedBusinessBadge`: `variant="chip"` is the 2.1 pill: the word alone, 12 SemiBold success green on `successWash`, 24 high, 10 each side, over an opaque `surface` so dark mode's 16% wash still reads on a photo (was a solid brand fill with the shield). New prop `size?: "sm" | "md"` (default `"sm"`, `mark` only): `"md"` is the owner profile's 14/20 SemiBold word, 4 from the shield (2089:36248).
  - `SectionHeader`: the subtitle is `dim` (was `body`) and sits 4 under the title (was 2); only `owners-review.tsx` passes one (2089:24740).
- **Pass 2 kit changes (main-thread decisions D1, D3, D4; D11 below; props unchanged, every story's call sites inherit them):**
  - `CustomBottomSheetModal` scrim (D1): **light mode is 40% black on every sheet**, `frame` or not, as every flow frame's scrim layer draws it (`#00000066`). Dark is unchanged (60% with `frame`, else 50%). `frame` now only matters in dark mode. Exported `sheetScrimOpacity(dark, frame)` for tests. Sheet frames in every section (04, 05, 06, 09, 10, 13, …) lose their scrim note in light; re-diff them.
  - `DateRangePicker` scrim (D1): `#00000066` in light, set in the picker only; dark keeps `ink.scrim(true)` (60%). The shared `ink.scrim` token is **unchanged** (45% light), so anything else drawing it still gets 45%.
  - `Avatar` with no photo (D3): the frames' "Avatar (initials)": a `brandPanel` (#EDEDFC) disc, **no ring**, initials SemiBold, `allowFontScaling={false}`. Size-keyed: `size >= 72` is 20/28 `brandText` (03 2089:36248 / 36523); smaller is 14/20 `textBody` 70% (03 2089:24740, 01 chat at 48, 04 reviews/owner at 40/48). The per-person hued disc with white initials is gone. A photo still has the 1px `line` ring over `brandWash`. Frames that draw a **different** avatar, which this does not match (the owning story adds an optional prop or draws its own): 04 cart / booking-dates-card / 2089:24972 (40, brand 14/20; `cart/cart.tsx`, ENG-429), 05 review-and-book-card (40, brand Bold 16/24; `booking/card-lines.tsx`, ENG-430), 08 shop-booking (40, brand SemiBold 16/24; `card-lines.tsx`, ENG-433), 14 notifications (48, brand 16/24; `profileScreens/notification.tsx`, ENG-439). 12/13 draw the 48 brand 16/24 with a ring, which ENG-438's local `ProfileAvatar` (`profile/post-auth/profile-img.tsx`) already draws; left as is.
  - `FavouriteButton` `tile` (D4): the **saved** heart is solid `#635BE8` (brand; the disc is white in both themes), as Saved 2089:27772 fills it (was `darkColors.danger`). The unsaved black outline is unchanged. The PDP's chip (`onPhoto`) and `ink` hearts keep red: no frame draws them saved.
- **Pass 2 shared address-picker change (D11, 03 2089:32313; props unchanged):**
  - `AddressRow` `trailing="radio"`: a 72pt row on the sheet's gutter with no rule between rows (no side inset), a bare outline `MapPinIcon` 24 `textDim` whatever the address type, title Medium 16/24 over the line 14/20 `dim` (two lines max), **no Default tag**, and a solid brand `CheckCircleIcon` 24 on the chosen row only. `AddressRowSkeleton` takes `picks` for the same 72pt shape while loading. The `chevron` (saved-addresses list, ENG-438) and `change` variants are unchanged.
  - `AddressPickerSheet`: the old Cancel link is gone; the sheet opens with `SheetHeader` (title + close X, `grabber={false}`) and has one snap at its content height (73 header + 28 description + 72 per row incl. the action rows + 1 hairline + 19 + `insets.bottom`; loading counts two rows, error/empty one) instead of 65%.
  - Inherited by every picker caller: ENG-429 `booking/choose-dates.tsx`, ENG-435 `list-flow/review.tsx`, ENG-436 `post/about-product-form.tsx` (and ENG-427's own `search-results.tsx`). Those stories re-diff their picker frames.
- **Adoption correction:** `search-results.tsx` has no bottom bar in any frame. Its "Button over `insets.bottom`" was the filter sheet's footer, now `SheetFooter`; the `BottomBar` row below no longer lists it.

## ENG-459 additions

- **`StatusPill`** gains `icon?: ReactNode`, drawn before the label, 4 from it (the row gets `gap: 4` only when an icon is passed, so every existing pill is unchanged). The caller sizes and colours it, e.g. `<ShieldCheckIcon size={14} color={statusPillColors("success", color).fg} />` (solid). Proven by 13 2171:31839 (Profile's "KYC verified" badge, `profile/post-auth/profile-img.tsx`). `bank-account.tsx` moved to `StatusPill` in ENG-437 (no icon).
- **`KycChecks`** (`components/kyc/kyc-checks.tsx`, `checks: string[]`): what a KYC check covered, one row each, 2 apart: outline `CheckCircleIcon` 16 in `textBody`, 6, the label 14/20 at 70%. Used by `KycCard` (2095:26508); ENG-430's kyc-status validity block (05 2172:31760) imports it rather than drawing its own.
- **`KycChip`** gains `iconSize?: number` (default `size × 0.55`). `KycCard` passes 20 in its 40 chip (2095:26508); the nudge (22) and kyc-status (28 in 56) keep the default.
- **`KycCard`** draws its own "KYC" section heading (`role="groupHeader"`, `accessibilityRole="header"`), 8 above the card, outside the card's button; `style` places heading and card together and the whole section is absent when the status cannot be read.
- **`OptionRow`** / **`OPTION_HEIGHT`** (`components/list-flow/option-row.tsx`, moved out of `specs-card.tsx` by ENG-459 group C): the listing flow's choice row (52, label left, 22 radio or square checkbox right, hairline under all but the last), with new optional `accessibilityHint` and `trailing` (drawn left of the control). Used by the spec sheet (2097:31093, 2096:25258) and "What comes with it" (2168:31080).

## ENG-439 additions

- **Toast (`core/toast.tsx` `ToastBody`, proven by 14 2097:31861 and 2097:32179; props unchanged):**
  - Radius 12 (`radius.button`) on every toast (was `radius.card` 16).
  - Error and the other non-pill severities: width = screen − 48 (was 92%), 1px `line` border with the 4pt severity bar kept as `borderLeftWidth: 4`, `paddingLeft` 15 and 14 elsewhere (tile at x 19 as in the frame), gap 10, title SemiBold 16/24. Shadow DROP_SHADOW #00000014 0/4 blur 16 (iOS `shadowRadius` 8, Android `elevation` 1), light only; it replaces the theme `shadow`.
  - Error: the bar is `dangerStrong` (#D92D20); the 28 tile is r8 (was 12) on `dangerWash` and holds an **outline** `XCircleIcon` 18 (stroke 1.5) in `dangerStrong` (was the solid one in `danger`).
  - Success (simple, the lavender pill): only the radius changes. No shadow (the frame has none).
  - Warning, info and neutral have no frame: they inherit the new shell (radius, width, border, shadow, padding) and keep their own solid icons and colours. The error (white, red bar) and success (lavender) toasts keep different styles (REVIEW b4-05, still open).
  - `toast.test.tsx` pins both frames' numbers. App.tsx `AppToast` is unchanged; a toast fired over a `BottomBar` passes `bottomOffset: barHeight + 8` with the bar measured by `onLayout` (report-a-problem, feedback-review), as `products-screen.tsx` does.
- **Avatar (D3) and notifications:** `profileScreens/notification.tsx` draws its 48 initials disc locally (`brandPanel`, no ring, SemiBold 16/24 `brandText`: ENG-438's `ProfileAvatar` disc without the ring) and keeps kit `Avatar` only for a photo. Kit `Avatar` draws as before; `avatar.tsx` now exports `initialsOf`, which notifications imports instead of keeping a copy.

## ENG-430 additions

Props added; defaults unchanged.

- **`BottomBar` `BarAction.variant?: "outline"`** (05 2172:31760): the primary drawn as the neutral Secondary box (white, 1px `line`) with the Primary's 16/24 SemiBold label in the button's resolved colour (black when live). Used by `kyc/status.tsx` while Re-verify is the body's main action.
- **Kit `Button` gap:** there is no 56-high Primary with a 14/21 Bold label. `kyc/status.tsx` draws Re-verify (31760) locally with a `ReverifyLabel` child that reads `useButtonLabelColor`.
- **`booking/card-lines.tsx`:** `ShopHead` and `LineRow` take `variant?: "cart" | "review"` (default `"cart"`, unchanged); `LineRow blocked?` draws the amount at 60% (27469).
- **`booking/get-help.tsx` `GetHelp layout?: "list"`**: the `ListRow` list (05). `GetHelpSheet` is still ENG-431's.
- **`booking/timeline.tsx` `Timeline`**: an empty `when` draws no time line; steps carry `a11yState`. **`PaymentsList`**: status as kit `StatusPill`s.
- **`booking/parts.tsx`:** `TextButton` is SemiBold 14/20 with `align`, `loading` and `accessibilityHint`, and uses `dangerStrong` for the danger tone; `Panel` is r12; the `MoneyLine` note is at 60%. Inherited by 06, 07, 08 and 09. `MoneyLine struck` now draws the struck amount and the amount as one text, a space apart ("₹59 ₹0", 05 2089:27091), instead of two texts 12 apart: `shop/booking.tsx` and `shop/handover.tsx` (ENG-433, ENG-434) re-diff their fee rows. `THUMB` (56) is exported.
- **DevFixture (`screens/dev/fixture.tsx`)** resets the stack to `MainTabs` + the fixture's route instead of replacing itself, so an earlier fixture's screens no longer sit below (they re-read the new fixture's responses).
- **`CancelSheet`** is Sheet · Confirm destructive (05 32636); it is also opened by `pay-rent.tsx` and `booking-details.tsx` (ENG-431).

## ENG-431 additions

Props added; defaults unchanged unless a line says so.

- **`booking/parts.tsx`:**
  - `Thumb inset?: number` (06 2089:30076: the 64 thumb holds the photo at 52 on `surfaceMuted`). The `more` badge is now solid black r999, padding 2/6, SemiBold 12/16, 4 from the right and 2 from the bottom (default changed; only `rentals.tsx` and `booking-details.tsx` pass `more`).
  - `SummaryCard` opt-ins: `lineTone?: "body" | "default"`, `footerTone?: "plain" | "brand"` (`brandPanel` strip, padding 10/16, no hairline), `footerPadding?: number` (33282 uses 16), `thumbInset?: number`. The title row is top-aligned (30076); no 05/08 caller passes `right`.
  - `TextButton size?: "inline" | "bar"`: `bar` is Bold 14/21 in a 44 box with no hitSlop (33096, 33177, 20802).
  - `BottomBar smallPrint?: ReactNode | string`: a strip above the bar that carries the hairline, 12 padding (text at 13), 24 sides, 12/16 at 60%, centred (33096, 33177, 36971, 37117, 37174, 20802). `layout?: "cta-text"`: gap 4, bottom padding 4 + inset.
- **`booking/items.tsx` `ItemRow compact?: boolean`**: the 2.1 Item row, 48 thumb, padding 12, gap 12, right-aligned amount column, struck look; `children` sit 8 under the title, `chip` on its own line with 12 below (33177, 35964).
- **`booking/payments-list.tsx` `PaymentsList amountWeight?: "semibold" | "bold"`** (33282 Bold; 05 keeps SemiBold).
- **`shop/segments.tsx`**: option `accessibilityLabel?` ("Active, 3"), additive, no look change (Decision 4).
- **`lib/booking.ts` `stagePill`**: Accepted is `success`, Lapsed is `neutral` (30076, 30215; REVIEW b3-09).
- **`core/list-row.tsx` `ListRow`**: `disabled?` (35891: label at 70%, no chevron, `accessibilityState` disabled) and `subLines?` (default 1; 35767, 35891, 35964, 37117, 37174 draw two-line subs).
- **`handover/parts.tsx`:**
  - `Block` opt-ins `boxed?` (default true), `gap?`, `padding?` (both default 14), `titleWeight?` (`"bold"` default, `"semibold"` for 06: 35891, 35964, 37117, 20980).
  - `StatusChip` (new export): 44 high, r12, `line` edge, Medium 14/20; chosen is `brandPanel` with a `brand` edge and SemiBold brand; 50% when shut.
  - `StatusButtons`: default look changed to the `line` edge and Medium/SemiBold labels (06 and 09 2094:23133 agree; geometry unchanged).
  - `CallButton`: default changed to compact 44, no icon, 14/20 SemiBold brand, note 12/16 at 60% (06 35891 and 09 2095:23664 agree). Opt-in `faded` (36101) fades the whole button to 50%.
- **`booking/collect-items.tsx` `ChoiceRow`**: defaults now `brandPanel` fill, padding 16, gap 12, SemiBold title (06 36846 and 07 33643 agree). Opt-in `ring="line"` for the unchosen radio.
- **`booking/get-help.tsx`**: `GetHelp seed?: "open" | "sent"` (dev only, passed by `day-of.tsx`); `GetHelpSheet` is `SheetHeader` + `SheetFooter`, content 8/24/24 gap 16, a 110 note box. Every `GetHelp layout="row"` caller in 07/08/09 opens the restyled sheet.
- **`handover/rider-row.tsx` `RiderRow({ rider, call, caption })`** (new; NEW · Rider row 2114:30685): name 16 SemiBold, vehicle and plate 12/15 at 60%, two 40 `brandPanel` discs with 20 outline brand icons 12 apart, `hitSlop` 2, caption 8 below. Shows whenever `riderContact(rider)` is non-null, as `RiderContact` did; with no rider name the title is "Your rider".
- **`handover/photo-row.tsx` `PhotoRow layout?: "row" | "grid"`** (default `row`; its add row was later restyled by ENG-432, below): `grid` draws 78 tiles r12, 10 apart, and a dashed `brandPanelLine` add tile (21117, 21182; 07 2089:25743 and 09 2097:28524 draw the row look).
- **Not changed:** `BookingLoadError` (06 33060 draws lavender, 08/13 draw danger; Decision 5 default), `card-lines` `Chip` (no 06 frame draws it), `booking/timeline.tsx`.

## ENG-437 (implemented)

Props added; nothing renamed or removed.

- **`Chip`**: `width?: number` and `justifyContent: "center"` (proved by 12 2096:30129, the TimeSheet's half-hour grid of 79.5×40 chips, 8 apart).
  - With `width`, the chip is that wide, its 16 side padding goes and the label is centred: the kit's fixed-width chip lets "10:30 pm" (about 62 wide) run over the padding, which RN would otherwise wrap inside 79.5 − 32. No line cap: at a large text size a long label wraps rather than truncating.
  - Without `width` nothing moves: a hugging chip has no free space, so the centring is a no-op for every existing caller (checked: every caller sits in a row, a wrapping row or a horizontal scroll), so the DevKit chip frames 2073:14384 and 2073:14386 are unchanged.

## ENG-434 additions

Props added; defaults unchanged.

- **`Button` `variant="ghost" tone="danger"`** (`ButtonTone` gains `"danger"`): the kit Text link in `dangerStrong` (#D92D20), Bold 14/21 in the same 44 box with no padding. It is the same token as `booking/parts` `TextButton tone="danger"`. Disabled dims it to `textDim` like every non-primary. Proven by 09 2096:26964 "Tertiary link · Report a problem" (#D92D20, Bold 14, line 150%). Tested in `kit-button.test.tsx`.
- **`BarAction.tone?: "danger"`** (`core/bottom-bar.tsx`): read by the `cta-text` secondary only, which it draws as the ghost danger link above. Proven by 2096:26964's CTA+Text sticky bar ("All good · show my code" over "Report a problem", strip p16/24/4/24, gap 4). Used by `shop/return.tsx`. Tested in `kit-bottom-bar.test.tsx`.
- **Shared capture pieces (group B, `components/capture/*`; defaults move only where 06/07 agree, every 09-only look is opt-in):**
  - `CodeInput`: boxes 56 high, r12, 8 apart, white with a 1pt `line`, digit Bold 20/28, at most 44 wide and centred (07 and 09 agree). `fill?: boolean` lets them share the full width (09 2094:23133, 50.33 each across 342). `initialValue?: string` is a design fixture's seed (dev only); a `round` change still empties the boxes, the mount does not.
  - `CodeBoxes`: 56 high, r12, 8 apart, digit Bold 20/28; the default is 44 wide, `surfaceMuted` with a 1pt `line`. `variant?: "shop"`: full width, white with a 1pt `brandPanelLine` (09 2096:27115).
  - `MomentSets`, `ReturnSets`, `TwoSets`, `IncludedList`: `variant?: SetVariant` (`"shop"`): the 09 sets (column gap 16, photo 56 high r8, a photo not taken yet white with a dashed 1pt `line`, the 16-high video line) and the 09 included list (48 rows with dividers, outline check-circle 20 in `success`: the layer is named "check", its vector is the circle). `ReturnSets`' whose-photos switch is the 09 segmented control for every caller (only 09 draws it).
  - `RecordCardBody lift?: boolean` and `liftedAction(record, skip?)`: the screen draws the record's "open" button as its `BottomBar` primary, and the card leaves it out (a Retry stays in the card). Only a screen's own record lifts.
- **Consumed, not changed here:** the shop day-of screens (`shop/handover.tsx`, `shop/courier.tsx`, `shop/return.tsx`) use ENG-431's `ListRow`, `CallButton` and `PhotoRow` as they are. The 09 looks they need (R1–R5 in `docs/feature/ENG-434/plan.md` §1.6: the three-line, padded, dim no-show row with its chevron; `CallButton noteGap`; `PhotoRow thumb`/`addStyle="outline"`) are ENG-431's opt-ins, and the frames that draw them are re-diffed once ENG-431 merges.

## ENG-432 additions

Props added; defaults unchanged unless a line says so.

- **`Chip height?: number`**: `minHeight` in place of the kit's 40 (07 return-window: slots 48, days 44). Used by `return-window.tsx`.
- **`Chip align?: "start"`**: with `width`, 16 left padding and 0 right, the label start-aligned on one line and shrunk to fit, as the old slot label (07 2089:22208: "4:00 – 5:00 pm" at x17 in a 165 chip). Without `width` it does nothing. DevKit 2073:14384/14386 and ENG-437's TimeSheet 2096:30129 pass neither prop.
- **`ConfirmSheet footer?: "sheet"`**: the kit Sheet footer (hairline, 52 Primary, SemiBold 14/20 "Cancel" link 8 below) in place of the Confirm destructive actions; the body sits 8 under the header and 24 above the footer, and the actions are 113 (07 2089:34057, 34117, 34192). `confirmSheetHeight(title, body, blocked = 0, footer?)`: 34057 at (1, 3) is 278; every existing call is unchanged. `fault-report.tsx`, `claim.tsx` (34117) and `shop/report-problem.tsx` (34192) pass it; all three open it from a dev seed `design.confirm` (`onReady`).
- **`booking/collect-items.tsx` `ChoiceRow look?: "thin"`** (07 2089:33643's "Choice"s): a 1pt edge in both states (80 high) and a 20 radio, a 6pt `brand` ring when chosen, else a 2pt `inputLine` one. Only `fault-report.tsx` passes it; 06's default is unchanged.
- **`handover/photo-row.tsx` default add row (changed default):** 52 high, a dashed 1pt `line` edge, plus 18, 8, SemiBold 16/24 in brand, as every frame that draws it (07 ×10, 09 2097:28524/28706). The `grid` look (06) is unchanged. It reaches claim, report, not-as-described, shop report-problem and shop courier by import: re-diff 09 2097:28524 and 2097:28706.
- **`BottomBar` primary (changed default):** every bar primary has no side padding (it was the Button's 20), so its label is centred in the full box and a long one keeps one line: 07 2171:30925's 325pt "Ask the shop for 2:00 – 3:00 pm Sun 8 Nov" at x8.5 in 342, and 09 2171:31305's bar Primary p0. A label that already fit moves nowhere (centred either way). The `labelSize="compact"` primary keeps its 52. The `Button` base keeps 20 for the hugging kit Action (2074:14392). The `secondary-primary` halves already had none. Tested in `kit-bottom-bar.test.tsx`.
- **`claims/evidence.tsx` `EvidenceStrip size?: number`**: tile size, default 72 (09 unchanged); the customer's `claim.tsx` passes 64 (07 33797, 33989).
- **`capture/camera-off.tsx` `CameraOffNotice` (changed default):** the Notice and "Open Settings" are 8 apart (was 4) and the link is start-aligned (07 2089:25858), everywhere it draws (report, capture, PhotoRow screens in 06/07/09). Dev seed `params.design.camera: "on" | "off"` (read through `NavigationRouteContext`, so it also renders outside a navigator) overrides the permission, so fixtures diff the same on the camera-denied iOS rig and the phone.
- **`capture/record-card.tsx` `UploadBar height?: number`**: with it, the bar is that height and the fill's end is rounded (07 2089:26215 draws 8); the default 6 with a square end stays for 09 2094:23454.
- **`RecordCardBody lift` (ENG-434) adopted by `booking/return.tsx`:** only while the code is typed before the item is recorded (31299), and only when `liftedAction` returns the button; the courier cards (31511, 2171:31090/31194) and `theirRecord` keep theirs.
- **`capture/record-card.tsx` `RecordCardBody look?: "inset" | "flat"`**: the customer's return (07): the title SemiBold with its text 2 below, then 12 to the rest; `inset` keeps the card (2089:31299), `flat` drops its edge and padding and draws the button as the compact tonal `outline` (31511, 2171:31090, 2171:31194). A warning card keeps its wash. Without it the 09 card (gap 8, Bold) is unchanged. `booking/return.tsx` passes `flat` for a courier return, else `inset`.
- **`booking/parts.tsx` `TickRow` default (changed default; `variant="shop"` unchanged):** p14/16, gap 12, the ticked disc's check is the outline one at 14 / stroke 2.5 (07 2089:26132, 2168:30842, the only frames that draw this look). Rows with a divider are 53, as drawn.
- **`CameraOffNotice style?`**: `PhotoRow` passes `marginBottom: 4`, so its add row is 12 under the notice (07 2089:25858) and still 8 under the photos (25743).
- **`capture/code.tsx` `CodeInput error?: boolean`**: every box takes the `dangerStrong` edge while the last try's refusal shows (07 2089:31397); `booking/return.tsx` passes it, the capture and shop handover code inputs do not (no frame draws theirs refused).
- **Not changed:** the disabled Primary. 07 2171:31003 draws `Button/Type=Disabled` #E6E6E6 with a 50% label, but SPEC asks for #CAC8F7, REVIEW's Fix pass leaves the disabled look as the user's call, and 07 2089:31397, 05 (30670, 27180, 31960, 31869) and 10 (31313, 31080) draw #CAC8F7.

## Adoption

Each new kit component replaces hand-rolled code that is still in the screens. The flow story that owns a screen moves its call sites; nothing here moves them early. A screen's story follows its frames' section in `figma/index.tsv` (02 auth → ENG-428, 03 home/discovery → ENG-427, 04 → ENG-429, 05 → ENG-430, 06 → ENG-431, 07 → ENG-432, 08 → ENG-433, 09 → ENG-434, 10 → ENG-435, 11 → ENG-436, 12 → ENG-437, 13 → ENG-438, 14 → ENG-439). Paths are under `src/`.

The `StatusPill`, `Chip`, `StepProgress` and `MapPlaceholder` rows were read. The `BottomBar`, `SheetHeader`, `SheetFooter` and `ListRow` rows are **candidates** from a grep (a `Button` over `insets.bottom` without `BottomBar`, a sheet without `SheetHeader`, a `ChevronRightIcon` row); the owning story confirms each one. Chat (`chat-details.tsx`, `chat/attachment-sheet.tsx`) has no frames in the index, so it has no story and stays as it is.

| Component | Replaces (hand-rolled today) | Moved by |
|---|---|---|
| `BottomBar` | Sticky CTA strips built from a `View`, `insets.bottom` and a `Button`. The booking screens already use it through `booking/parts` `BottomBar`. | ENG-429 `products-screen.tsx`, `cart/cart.tsx`, `addresses/address-details.tsx`; ENG-430 `kyc/intro`, `kyc/details`, `kyc/status`, `booking/outcome.tsx`; ENG-431 `booking/booking-details.tsx`, `booking/day-of.tsx`, `booking/courier-day-of.tsx`; ENG-432 `booking/return.tsx`; ENG-433 `shop/booking.tsx`, `shop/quick-block.tsx`; ENG-434 `shop/handover.tsx`, `shop/return.tsx`, `shop/courier.tsx`, `booking/claim.tsx` and `booking/report.tsx` (their 09 frames are the only ones that draw these bars; `booking/claim.tsx`'s `SheetHeader` row stays ENG-432's: no 09 frame draws a claim sheet besides `ConfirmSheet`, which already has one); ENG-435 `list-flow/*`, `shop/draft-photos.tsx`; ENG-437 `bank-account.tsx`, `rental-delivery.tsx`, `rental-hours.tsx`, `rental-gst.tsx`, `delivery-areas.tsx`, `shop-address.tsx`; ENG-438 `addresses/saved-addresses.tsx`; ENG-439 `report-a-problem.tsx` and `feedback-review.tsx` (done, `full-cta`), `unavailability_form_inputs.tsx` (children mode: "Submit" keeps its chevron) |
| `SheetHeader` | A sheet's own title row (and close X) inside `CustomBottomSheetModal`. `ConfirmSheet` already uses it. | ENG-427 `search-results.tsx`, `addresses/address-picker-sheet.tsx`; ENG-429 `products-screen.tsx`, `product/product-specs.tsx`; ENG-430 `booking/cancel-sheet.tsx`; ENG-431 `booking/day-of.tsx`, `booking/collect-items.tsx`, `booking/get-help.tsx`; ENG-432 `booking/end-early-sheet.tsx`, `booking/fault-report.tsx`, `booking/claim.tsx`; ENG-433 `shop/today.tsx`, `shop/ring.tsx`, `shop/quick-block.tsx`, `shop/*-sheet.tsx`, `shop/pick-sheets.tsx`; ENG-434 `shop/report-problem.tsx`; ENG-435 `list-flow/sheets.tsx`, `list-flow/category-sheet.tsx`, `list-flow/specs-card.tsx`, `list-flow/add-photos.tsx`, `list-flow/review.tsx`; ENG-436 `edit-product.tsx`, `post/product-image-grid.tsx`; ENG-437 `rental-settings.tsx`, `rental-delivery.tsx`, `rental-hours.tsx`, `bank/unlock-sheet.tsx`; ENG-438 `profile/post-auth/*`, `profile/pre-auth/profile-pre-auth.tsx`, `addresses/address-details.tsx` (its ConfirmSheet frame) |
| `SheetFooter` | The `Button` column at the bottom of those sheets. | The same stories and files as `SheetHeader` |
| `ListRow` | Rows built from a label and a `ChevronRightIcon`. `ProfileRow` already draws through it. | ENG-429 `products-screen.tsx`, `product/product-owner.tsx`, `cart/parts.tsx`; ENG-431 `booking/booking-details.tsx`; ENG-433 `shop/today.tsx`, `shop/booking.tsx`; ENG-434 `handover/parts.tsx`; ENG-435 `post/taxonomy-list.tsx`, `list-flow/review.tsx`; ENG-436 `post/unavailability-editor.tsx` (EditProductAvailability); ENG-437 `rental-settings.tsx`, `rental-delivery.tsx`, `bank-account.tsx`; ENG-438 `addresses/address-row.tsx` |
| `StatusPill` | `bank-account.tsx` `StatusChip` moved in ENG-437, Profile's hand-rolled "KYC verified" badge in ENG-459 (`StatusPill` has an `icon` slot since ENG-459). `booking/parts` `Pill` and `ListingStatusPill` already draw through it. `booking/card-lines.tsx` `Chip` is tinted too but carries a View action, which `StatusPill` has no slot for: ENG-431 decides. | ENG-431 decides `card-lines.tsx` |
| `Chip` | The search-results category rail and the filter sheet's spec chips (done, ENG-427; the Filters bar's `Pill` stays its own: the frame's Filter pill has gap 8 and a 16 icon) and `post/plan-pricing.tsx` `Chip`. Not `list-flow/scan-panel.tsx` `Chip`: that is an animated, display-only detection chip, not a choice. | ENG-427 `results-rails.tsx`; ENG-435 `plan-pricing.tsx` |
| `StepProgress` | `auth/headerIndicator.tsx` draws it directly over `SubpageHeader variant="back-only"` (ENG-428, with `fill` and `gap={6}`, no label); `PageIndicator` is deleted. | Done (ENG-428) |
| `MapPlaceholder` | None found: no screen has a hand-rolled map stand-in. It stands in for `MapView` in state frames and design fixtures. | Where a fixture shows a map: ENG-428 `auth/location.tsx`; ENG-429 `product/product-map.tsx`, `addresses/address-details.tsx`, `post-screens/location-modal.tsx`; ENG-437 `rental-delivery.tsx` |

ENG-439 Adoption corrections:
- **ListRow not adopted, per frame:** the `faqs.tsx`, `contactUs.tsx`, `who-we-are.tsx` and `report-a-problem.tsx` rows came from a chevron grep. The frames draw flat accordion rows (FAQ), kit Secondary buttons (`Button variant="outline"`, Contact Us and Who we are) and a text-link email footer, not List rows.
- **Does not apply:** `unavailability_form.tsx` (the old location-first step) has no frame and no route reaches it, so its `BottomBar` and `SheetHeader` rows were removed.

## ENG-436 additions

Props added; nothing renamed or removed.

- **`ConfirmSheet`** gains `blocked?: string` (proven by 11 2094:23925, archive refused for an open booking):
  - It draws a kit `Notice tone="danger"` (no title) 16 under the body, and the confirm `disabled` (kit disabled look: box unchanged, `textDim` label; the frame's instance opacity 0.4 is recorded as a heat-map note, not drawn).
  - Unlike `error` (a failure to retry, said in the body slot), it means there is nothing to retry until the reason goes away. `error` and every existing caller are unchanged.
  - Height: the Notice's text is measured in the hidden copy at the sheet's text width less 64 (16 + 20 icon + 12 + 16: 278 on a 390 phone), and adds 16 + 32 + 20 × lines. `confirmSheetHeight(titleLines, bodyLines, blockedLines = 0)` takes it as an optional third argument: 2094:23806 is `(1, 3)` = 265 and 2094:23925 `(1, 3, 2)` = 353 (the frames' 286 / 374 less the 21 home strip). Two-argument calls are unchanged. Tested in `components/__tests__/confirm-sheet.test.tsx`. DevKit 2110:30387 re-diffed after the change: 0.57% iOS, 0.88% Android, as before.
- **`MyProductCard`** (`core/my-product-card.tsx`, not in the barrel; My products only) gains `children?: ReactNode` (drawn under the card, inside its touchable, 8 apart) and `a11yExtra?: string` (appended to its label before "Opens the product editor."): the whole cell is the tap target (REVIEW "beyond the current app", 2026-11-23). Its location line is hidden, as 2093:22122 hides it; the prop is still accepted. The 1pt `line` edge over the photo is gone: the frame's Image has no stroke (2093:22122 0.39%, 2093:22300 scroll 0.58% on iOS after the removal). A draft with no photo fills its slot with `surfaceMuted`, and the Flagged overlay is the frame's `#FFFFFFD9` wash with `dangerStrong` glyph and words.
- **`listing-status.tsx`** (not kit; recorded because 04 and 10 render it): `listingStatusReason(status, reasons, waits)` is exported (the pill uses it; My products and Edit product place the line themselves). `ListingStatusPill` loses `fullReason` (Edit product was its only user); its default output is unchanged. `ListingPrompts` is SemiBold (was Bold). `HeldChange` (non-compact) and `HeldFormNotice` draw as the kit warning `Notice` with their titles, and `HeldFormNotice` has no outer margins: each caller places it.
- **Adoption:** `edit-product.tsx` moved its legacy `IconButton` rows to `ListRow` and its hand-rolled archive sheet to `ConfirmSheet tone="danger"` (the `SheetHeader`/`SheetFooter` row of the table above).

## ENG-440 additions
Props added; defaults unchanged unless a line says so.
- **`CheckBox`** gains `size?: 22 | 24` (default 22). The box is r6 at both sizes (was a 22 r12 circle): off is a 1.5 `textDim` stroke, on is a `brand` fill with a white check (16 in the 24). The 44 target stays, offset by (44 − size) / 2 so the box sits on the gutter. 05 and 08/09 pass 24 (2089:26998, 30670, 34379, 2092:21288, 2095:24071); 10, 04 and 13 use 22 (2094:24997). `TermsTick` (`OwnerTermsTick`, `RentalTermsTick`) passes `size` through. Rows that are one touchable (delivery-areas, option-row) draw their own box. `offLine?: "textDim" | "brandPanelLine" | "line"` (default `textDim`) picks the off stroke; `line` is 2pt, and `brandPanelLine` also fills the box with `surface` (05's terms, arrival-window and licence ticks).
- **`TermsTick`** gains `leadTone?: "default" | "body"` (default body), `underline?` (default true) and `offLine` (passed to `CheckBox`). **Changed default:** `RentalTermsTick` now draws 05's look, a black lead, no underline and the `brandPanelLine` box; `OwnerTermsTick` is unchanged (10's body lead and underlined link).
- **`SheetFooter`** honours `primary.variant: "outline"` (the kit Secondary box: white, 1px `brandPanelLine`, and the 16/24 SemiBold label in `brandText`; 07 2089:29262. `BottomBar` keeps the neutral box) and `secondary.tone: "danger"` (the link in `dangerStrong`; 10 2094:25236).
- **`SectionHeader`** gains `titleLines?: number` (default 1). booking outcome passes 2 (2089:32732 at 360 dp).
- **`ListRow`** gains `padded?` (paddingVertical 12, no minHeight: 70 two-line, 110 three-line; 09 2094:23133), `labelTone?: "dim"` (label and sub at 60%) and `flush?` (no side padding). An explicit `chevron` now wins over `disabled` (the default stays no chevron when disabled).
- **`GetHelp`** gains `padded?` (09's 70 rows) and `inset?` (08's 342×72 in-gutter row without the icon, 2093:21769).
- **`CallButton`** gains `noteGap?: number` (default 4; 09 passes 12). Shut and not faded, it draws the neutral box (2094:23337); `faded` keeps the 50% brand look.
- **`BookingLoadError`** gains `tone?: "danger" | "brand"` (default danger). 06 passes brand (2089:33060).
- **`Notice`** gains `action?: ReactNode`, drawn under the body text and not nested in it (12 2097:29504).
- **`Stepper`** default is now the 44 disc (r22) of 12 2097:29301 (was 50); `compact` is unchanged.
- **`RingPermissionCard`** gains `icon?: "bell" | "warning"` (inline; 12 2096:26472). The stacked layout is the r12 warning panel without a border (10 2097:31046).
- **`DayPickerModal`** gains `variant?: "settings"` (no footer hairline, 2096:26658 row pitch); its ghost secondary keeps the 20 side padding, so the footer halves are the frame's 150/150.
- **`TaxonomyList`** gains `variant?: "sheet" | "screen"` (default sheet; screen is the kit List row look of 14 2097:32382 / 32606 and 11 2095:23112: gap 16, Medium label, 20 chevron at 60%, search to list 8, the 56 context row with a hairline, results without the parent glyph, outline x-mark clear) and `searchGlyph?: 20 | 24` (default 20 in a 16-padded field; 14's request screen passes 24, padded 12).
- **`DateRangePicker`** gains `variant?: "request"` (14 2097:32832: an unpadded r16 card with a `line` border, header 16/24/8/24, Sun..Sat, "D MMM" range, 16/24 days, a 36 band with brand middle days, today as a 1.5 `line` ring, calendar 8/10/12/10, footer hairline 16/24 gap 8).
- **`PickupField`** (and `PickerField`) gains `variant?: "review" | "edit"` (default review, 10 2083:14692). `edit` (11 2096:26057): label gap 2, block gap 8, the 48 field box, glyph at 70% and an outline 60% chevron, 1.25 strokes. `about-product-form.tsx` passes it.
- **`PlanPricing`** gains `variant?: "review" | "edit"` (default review). `edit` (11 2096:26057, 25867): field-label heading, Bold plan titles, plans 12 apart with no hairline, the 48 price field with a Bold ₹, the minimum rental row gap 12 with a 16/24 count. Its 36 brand-panel step discs wait on a `Stepper` look (G2's file).
- **Time ranges:** `windowTime()` (and so `windowLabel`/`windowSummary`) and the shop hours range join each time to its am/pm with U+00A0 and the dash to the time before it, so a range can break only after the dash (2089:34317, 33282 at 360 dp). `clock()` and `time12()` are unchanged.

## ENG-440-B additions
Props added; defaults unchanged.
- **`Chip`** gains `count?: string`, a nested run after the label and two spaces, in `textDim` at the label's weight (08 2091:21515, 21610; 01 2083:16747). `shop/bookings.tsx` passes it.
- **`Button`** gains `labelWeight?: "semibold"` (warning only; 12 2096:29570 Sign out).
- **`BottomBar`** `BarAction.disabledTone?: "brandPanelLine"`: a blocked `cta-text` link in #CAC8F7, `textDim` in dark (10 2094:24997; `add-photos.tsx` passes it). `OutlineLabel({ label, tone? })` is exported; `BottomBar` passes `tone="neutral"`; `SheetFooter` and `fault-report.tsx` pass none (one copy). `end-early-sheet.tsx` "Try again" uses `SheetFooter primary.variant: "outline"` (07 2089:29262).
- **`Stepper`** (default disc only; `compact` unchanged) and **`CheckBox`** (`offLine="brandPanelLine"` fill) are transparent in dark (unsourced: no dark frames); light unchanged.
- **`PhotoRow`** `layout` gains `"r5"` (09 R5: 72 r8 thumbs 8 apart, the add row 12 under them, 52 r12 dashed 1pt `brandPanelLine`, p0/16, plus 18, gap 8, label SemiBold 14/20 brand; 2095:23918, 23805, 2097:28524, 28706). Only the 09 callers pass it: `shop/courier.tsx`, `shop/report-problem.tsx`, `booking/report.tsx` (shop/owner) and `booking/claim.tsx` (owner). `row` and `grid` are unchanged.
- **`MomentSets` / `IncludedList` / `TwoSets`** default (customer) look changed in place (06 2090:20802): What's included has no card; header and rows are 12 apart, top-aligned, ticks drawn by an inert, accessibility-hidden kit `CheckBox size={24}` (LineTick wrapper), item 16/24, note Medium 12/16 `warning` 2 under; tile labels centred. No new prop; `variant="shop"` unchanged.
- **Design fixtures:** every fixture, and DevKit, draws light; `[design-fixture] on: <id> (<os>)` and `no fixture for <id> (<os>)`; KITBOX carries `platform`. `frame_diff.py` takes `id@B[:H]` and `--no-tracker`; `kit_diff.py` runs on the OnePlus at 390 dp.
