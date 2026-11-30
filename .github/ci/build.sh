#!/bin/sh
# Full install + TypeScript compile, run inside node:26-slim by deploy.yml.
#
# This is the `builder` stage of ./Dockerfile moved out of `docker build`
# (same shape as HotelPoint's .github/actions/next-standalone): same image,
# same pnpm, same install. What it gains is that $DEPS_CACHE (the pnpm store)
# is a directory on the runner that actions/cache carries between runs, so a
# lockfile change downloads only the packages that changed instead of the
# whole tree. The output is dist/, which Dockerfile.ci copies in.
#
# No python3/make/g++ here, unlike the Dockerfile's builder stage: every
# allowBuilds package (@parcel/watcher, unrs-resolver, puppeteer) ships
# prebuilt or skips its download, and the prod-deps stage, which has never had
# a compiler, installs the same scripts fine. If an install ever fails on
# node-gyp, add them back here with apt-get.
set -eu

npm install -g --silent pnpm@12.23.0
pnpm install --frozen-lockfile --store-dir "$DEPS_CACHE/pnpm-store"

pnpm build
