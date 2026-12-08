# Contributing

Contributions are welcome in the form of reproducible defects, focused improvements, documentation corrections and concrete design proposals.

## Propose a change

Describe the task, the observed behavior and the expected result. A small example or failing test makes a defect easier to investigate. Use synthetic or suitably licensed public data in examples, and remove credentials, private conversations and personal records before sharing them.

Changes to authorization, record schemas or replay semantics should explain how existing tasks retain their meaning. Discuss those changes in an issue before implementing them. For documentation changes, check the examples, links and corresponding language versions.

## Verify code changes

For the root Python kit, run:

```bash
python tools/ados.py demo
python -m unittest discover -s tests -v
```

For changes to the local governance runtime, use the pinned setup in the [prototype README](prototype/ados-local/README.md) and its existing verification entry:

```bash
cd prototype/ados-local
npm run verify:governance
```

Include the commands you ran, their results and any checks you could not run. Keep test results separate from conclusions about scientific data or user experience.

## License

Contributions are included under this repository's Apache-2.0 license unless a different arrangement is agreed before inclusion. Preserve the license and attribution of third-party material.
