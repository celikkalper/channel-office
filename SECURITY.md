# Security

Channel Office runs on your own computer. The office server listens only on `127.0.0.1`, refuses browser requests from other origins, and serves media only from `workspace/channels`. Downloads through `npm run fetch` are limited to https links, known media types and the channels folder.

If you find a security problem, please don't open a public issue. Use GitHub's private vulnerability reporting on this repository (Security → Report a vulnerability). You'll get an answer as soon as possible.
