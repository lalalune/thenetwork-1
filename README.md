# Native Android deeplink rehearsal

December 1, 2026. Disposable Android 16 emulator, Chrome 133.0.6943.137 and Google Messages `messages.android_20250311_04_RC01.phone_dynamic`. The rehearsal pages were generated from revision `ecf79f048fa0ba3b4dd954179f8b0b745ad6ebe0` with fictional numbers and served on loopback. [Rehearsal draft #1173](https://github.com/eliza-research/thenetwork/pull/1173)

- Google Messages opened each rehearsal page from a fictional incoming SMS. Chrome received both loopback pages with HTTP 200. [Incoming A](incoming-message.png) · [Incoming B](incoming-message-b.png)
- Eight enabled assistant links invoked the expected GET navigation in Chrome with the assistant apps absent. The browser intercepted each exact target and stopped it. The emulator also blocked non-loopback IPv4 and IPv6 traffic. A2 was visible and had no link in the DOM. A Chrome prompt left native A2 touch delivery unverified. [Route results](browser-routes.json)
- D1 appended `&body=` to the fictional recipient and disabled the composer. D2 with `?body=` populated the recipient and the unsent `join friends.help` text. Changing only D1’s delimiter to a question mark populated the same fictional recipient and body in separate fields. [Native UI results](settled-original-native-states.json) · [Production SMS link](https://github.com/eliza-research/thenetwork/blob/ecf79f048fa0ba3b4dd954179f8b0b745ad6ebe0/packages/ui/src/brand/landing.ts#L66)
- The sent, outbox and queued SMS stores were empty. The local test server and scratch emulator stopped. [SMS store check](sms-provider-counts.txt)

Physical devices, installed assistant client handling and signed-in provider behavior still need verification.
