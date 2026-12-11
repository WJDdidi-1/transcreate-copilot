# Render from the repository root: vhs docs/demo.tape
Output docs/demo.gif

Set Shell "zsh"
Set FontSize 15
Set FontFamily "JetBrains Mono"
Set Width 1000
Set Height 620
Set Padding 18
Set MarginFill "#1e1e2e"
Set Theme "Catppuccin Mocha"
Set TypingSpeed 28ms
Set Framerate 20
Set CursorBlink false

Type "node scripts/demo-audit.mjs"
Enter
Sleep 13s

Sleep 2s
Type "npx -y transcreate-mcp-server"
Sleep 7s
