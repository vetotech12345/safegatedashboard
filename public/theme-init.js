// Apply the saved theme before first paint to avoid a flash of the wrong theme.
// Kept as an external, render-blocking file (not inline) so the CSP can forbid inline scripts.
try {
  var t = localStorage.getItem('mg-theme')
  var dark = t === 'dark' || ((!t || t === 'system') && matchMedia('(prefers-color-scheme: dark)').matches)
  if (dark) document.documentElement.classList.add('dark')
} catch {
  // storage unavailable: keep the default theme
}
