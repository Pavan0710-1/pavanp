# Account and call browser checks

Run a local static server, then use Python Playwright and Chromium:

```
python3 checks/account-auth-browser.py http://127.0.0.1:3150
python3 checks/account-call-browser.py http://127.0.0.1:3150 after --fixture-media
```

All Supabase requests are intercepted: these scripts do not create accounts or send production messages. Auth checks cover validation, autofill, fixture password login, a long account name, focus restoration, phone and landscape overflow. Call checks cover route menus, two sessions, accept, decline, mute, camera toggle, hang-up and retained draft. The explicit media fixture supplies synthetic media and simulated connection states; it does not prove network connectivity. Screenshots go to `/workspace`.

Omit `--fixture-media` to exercise actual WebRTC with fake capture devices and fixture signalling. On this Cloud computer, both the unmodified production baseline and the changed implementation exchanged offer/answer but did not establish media. Production authentication, real Supabase signalling, physical microphone/camera behaviour, and calls across networks remain unverified. The existing configuration has STUN servers but no TURN relay; restricted networks may require a separately approved relay configuration.
