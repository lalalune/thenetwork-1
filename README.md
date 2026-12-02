# iOS deeplink rehearsal

This run used a disposable iPhone 17 Pro simulator on iOS 26.5 (23F77). Safari was 26.5 (8624.2.5.10.4). Messages was 26.0 (1450.600.61.2.7). The test generated the exact #1173 page at `ecf79f04` with fictional 555-01xx recipients. A loopback server delivered the page. [Source revision](https://github.com/eliza-research/thenetwork/pull/1173/commits/ecf79f048fa0ba3b4dd954179f8b0b745ad6ebe0)

## Safari touch result

XCTest confirmed A1 was a link and A2 was split static text with no link. It touched the verified inert A2 row and checked that Safari stayed on the fixture. The fixture bytes matched before the test. The test passed.

[Page screenshot](exact-local-Safari.png) · [Touch recording](ios-safari-a2.mp4) · [Accessibility results](accessibility-results.txt)

## Messages drafts

Xcode's `simctl openurl` opened each exact URL on the simulator. In the control, only the D1 body separator changed. No test tapped Send.

| Case | Separator | Result |
|---|---|---|
| D1, paste-prompt join | `&body=` | Messages showed the expected Slop draft body. |
| D1 same-input control | `?body=` | Messages showed the same Slop draft body. |
| D2, Friends join | `?body=` | Messages showed `join friends.help`. XCTest confirmed the exact body and the To field. |
| Peon skill join control | `?&body=` | Messages showed `join peon`. |

The recipient value stayed unreadable in the simulator screenshots and the D2 accessibility check. The targeted D2 recipient test therefore failed. The simulator receipts establish app handoff and draft text. Physical iPhone and Android coverage and the installed assistant client checks remain open. The listed iPhone was unavailable on the host, and every attempted read command to the USB Pixel returned `error: closed`.

[Draft recording](ios-messages.mp4) · [D1](D1-native.png) · [D1 control](control-native.png) · [D2](D2-native.png) · [Peon control](peon-skill-native.png)

The notes and test commands were hand-written. The generated fixture, simulator capture, and XCTest results provide the evidence. [Apple command-line test reference](https://developer.apple.com/library/archive/technotes/tn2339/_index.html)
