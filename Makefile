.PHONY: test demo pack

test:
	node --test tests/core.test.ts

demo:
	vhs demo/autopair.tape
	vhs demo/vim.tape

pack:
	npm pack --dry-run
