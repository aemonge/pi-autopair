# Render from the repo root: vhs demo/vim.tape (or make demo)
# Fallback if pi does not start in a clean agent dir: Type "pi -e . -e npm:pi-vim-editor" on the normal config (no PI_CODING_AGENT_DIR).
# Enter only launches pi (it submits a prompt); Ctrl+C twice exits.
Output demo/vim.gif

Set Shell "bash"
Set FontSize 14
Set Width 1000
Set Height 620
Set Framerate 30
Set TypingSpeed 90ms

# Clean agent dir; -e . comes first so pi-autopair loads before pi-vim-editor. The first run
# installs pi-vim-editor, hence the longer wait.
Type "PI_CODING_AGENT_DIR=$(mktemp -d) pi -e . -e npm:pi-vim-editor"
Enter

Sleep 9s

# INSERT mode: ( pairs, and Backspace removes the empty pair.
Type "x("
Sleep 600ms
Backspace
Sleep 400ms

# NORMAL mode: ( stays a motion.
Escape
Sleep 800ms
Type "("
Sleep 1s

# Back in INSERT mode: ( pairs again.
Type "i"
Sleep 300ms
Type "("
Sleep 1500ms

# Exit: pi shuts down on the second Ctrl+C, which must land within 500ms of the first.
Ctrl+c
Sleep 300ms
Ctrl+c
