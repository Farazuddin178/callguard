---
name: callguard-release
description: Verify or publish a CallGuard web or tagged Android release, including production smoke checks, APK attachment, release notes and checksum.
---

# Release CallGuard

## Web

1. Check that the CI run for the release commit is green. Check the matching Vercel production deployment and open the public URL.
2. Run `npx playwright test --config playwright.live.config.ts`. Check the privacy headers and that the live scripted scam reaches the red alert. Record the commit, deployment, URL and smoke result in [docs/evidence/README.md](../../../docs/evidence/README.md).

## Android

1. Check Android CI and record the completed real-call and fallback checks using [the Android checklist](../../../android/README.md#verify-on-the-oneplus). Verify the release commit and choose an unused `android-v*` tag. Use the [signing instructions](../../../android/README.md#release-apks) if publishing a persistently signed APK.
2. When authorized to publish, push the tag and follow the [Android release workflow](../../../.github/workflows/android-release.yml). Verify the release points to the tested commit and contains `CallGuard.apk` for signed builds or `CallGuard-debug.apk` for debug builds.
3. Download the attached APK, calculate its SHA-256 with `Get-FileHash -Algorithm SHA256 <apk>` or `sha256sum <apk>`, and include the filename and checksum in the release notes. Include changes, install instructions and device test results. Record the release URL in the stage evidence.
