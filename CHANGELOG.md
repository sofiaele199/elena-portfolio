# Changelog

## 2026-12-05

**Status:** Preview

### Toolkit and menu

- The toolkit rows still drift on their own, but people can now drag them with a mouse, swipe on a phone or use a trackpad. The drift pauses while the mouse is over a row, and for a few seconds after someone scrolls, so they can read.
- The top-right icon is now a hamburger button. It opens a menu with all 10 sections (Home through Contact), and tapping one jumps straight there.

### Speed

The site was already fast, but there was room to improve. Both mobile and desktop now score a perfect 100 on Google's Lighthouse speed test:

| | Before | After |
|---|---|---|
| Mobile score | 96 | 100 |
| Mobile: first content appears | 1.9s | 0.9s |
| Mobile: main content loaded | 2.5s | 1.4s |
| Desktop score | 99 | 100 |

The three fixes:

- **Fonts:** the backup fonts are now served from the site itself instead of Google, so they no longer hold up the page.
- **First image:** the first image in the opening animation is now requested right away.
- **Caching:** return visitors' browsers now keep the site's files instead of re-downloading them.
