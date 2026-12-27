# Responsive Button Design Test - LOCUS

## Test Summary
Testing all button types across 8 viewports: mobile (320px, 375px, 425px), tablet (768px, 1024px), and desktop (1440px, 1920px).

## Button Components Tested

### 1. FlowButton (`src/components/ui/FlowButton.tsx`)
**Variants:** accent, secondary, ghost, danger, outline, glass, ink
**Sizes:** xs, sm, md, lg, xl, icon

### 2. AppleButton (`src/components/ui/apple/AppleButton.tsx`)
**Variants:** primary, tonal, ghost, destructive
**Sizes:** sm, md, lg

### 3. Supporting buttons
- VoiceDictationButton (`src/components/ai/VoiceDictationButton.tsx`)
- AIToolsTriggerButton (`src/components/ai-drawer/AIToolsTriggerButton.tsx`)
- DeleteCourseButton (`src/components/batches/DeleteCourseButton.tsx`)

## Test Viewports

| Device | Width | Category |
|--------|-------|----------|
| Mobile 1 | 320px | Small phone |
| Mobile 2 | 375px | iPhone SE/15 Pro |
| Mobile 3 | 425px | iPhone 15 Pro Max |
| Tablet 1 | 768px | iPad Mini |
| Tablet 2 | 1024px | iPad Air |
| Desktop 1 | 1440px | Standard desktop |
| Desktop 2 | 1920px | Large monitor |

## Test Plan

### 1. Button Resizing & Usability
- [ ] Verify all button variants resize correctly across viewports
- [ ] Ensure text remains readable at all sizes
- [ ] Check padding and spacing scales appropriately
- [ ] Verify icon-only buttons maintain minimum touch target

### 2. Touch Target Sizes (Mobile)
- [ ] Minimum 48px touch target requirement
- [ ] Check icon-only buttons have adequate hit area
- [ ] Verify small sizes (xs, sm) meet 48px minimum on mobile
- [ ] Note any buttons that fall below 48px

### 3. Hover Effects on Touch Devices
- [ ] Test that hover styles don't persist on touch
- [ ] Verify active/pressed states work correctly
- [ ] Check focus-visible rings remain visible
- [ ] Ensure no broken visual states on tap

### 4. Focus Order & Tab Navigation (Mobile)
- [ ] Test tab navigation sequence across all buttons
- [ ] Verify focus-visible outlines appear
- [ ] Check logical tab order (left-to-right, top-to-bottom)
- [ ] Ensure disabled buttons are skipped appropriately

### 5. Breakpoint Observations
Document any issues at specific breakpoints with button references.

## Initial Observations (to be filled during testing)

### FlowButton Variants at Different Viewports

#### Mobile 320px
- [ ] All 7 variants test
- [ ] Size variants: xs through lg

#### Mobile 375px
- [ ] All 7 variants test
- [ ] Size variants: xs through lg

#### Mobile 425px
- [ ] All 7 variants test
- [ ] Size variants: xs through lg

### AppleButton Variants at Different Viewports

#### Mobile 320px
- [ ] All 4 variants test
- [ ] Size variants: sm, md, lg

#### Mobile 375px
- [ ] All 4 variants test
- [ ] Size variants: sm, md, lg

#### Mobile 425px
- [ ] All 4 variants test
- [ ] Size variants: sm, md, lg

#### Tablet 768px
- [ ] All 4 variants test
- [ ] Size variants: sm, md, lg

#### Tablet 1024px
- [ ] All 4 variants test
- [ ] Size variants: sm, md, lg

#### Desktop 1440px
- [ ] All 4 variants test
- [ ] Size variants: sm, md, lg

#### Desktop 1920px
- [ ] All 4 variants test
- [ ] Size variants: sm, md, lg

## Known Issues (preliminary)

1. **FlowButton `xs` size**: The `min-h-[34px]` may fall below 48px touch target on some mobile viewports
2. **AppleButton `sm` size**: `min-h-[34px/38px]` may need verification against 48px requirement
3. **Icon-only state**: Both buttons have special icon-only sizing that needs touch target verification

## Test Methodology

1. Start local development server: `npm run dev`
2. Open browser devtools and toggle device toolbar (Ctrl+Shift+M)
3. Set each viewport width and test all button variants
4. Check computed styles for height, padding, and touch target size
5. Test keyboard navigation (Tab key)
6. Test touch interactions (click/tap)
7. Document any responsive issues with specific breakpoint and button variant references

## Next Steps
- Run initial tests on all viewports
- Document any issues found
- Create fixes for touch target size violations
- Verify hover/focus states work across all devices