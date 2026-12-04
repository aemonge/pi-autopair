# Render from the repo root: vhs demo/autopair.tape (or make demo)
# Fallback if pi does not start in a clean agent dir: Type "pi -e ." on the normal config (no PI_CODING_AGENT_DIR).
# Enter only launches pi (it submits a prompt); Ctrl+J inserts a newline, Ctrl+C twice exits.
Output demo/autopair.gif

Set Shell "bash"
Set FontSize 14
Set Width 1000
Set Height 620
Set Framerate 30
Set TypingSpeed 90ms

# Clean agent dir (default settings, keybindings and packages); -e . loads this checkout.
Type "PI_CODING_AGENT_DIR=$(mktemp -d) pi -e ."
Enter

Sleep 5s

# Pairs: every ( closes itself and the cursor stays inside.
Type "call("
Sleep 500ms
Type "sum("
Type "x, y"
Sleep 500ms
# Skip-over: ) steps over the closer that is already there.
Type ")"
Sleep 500ms
Type ")"
Sleep 800ms

# New line without submitting.
Ctrl+j
Sleep 300ms

# Fence: the third backtick on an empty line, closing fence below.
Type "```"
Sleep 1s
Type "ts"
Sleep 800ms

# Backspace on an empty pair deletes both.
Type "("
Sleep 600ms
Backspace
Sleep 2s

# Exit: pi shuts down on the second Ctrl+C, which must land within 500ms of the first.
Ctrl+c
Sleep 300ms
Ctrl+c
