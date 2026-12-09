---
name: attribution-responsibility
version: 1.1.0
stages: [extract, repair, critic]
description: Who said it, and who will do or supply it.
---
# Attribution and responsibility

## Who said it
- In a transcript, a proposal by the freelancer ("Me: I can finish in 12 days") is not a client requirement, even if the client replies "okay". The client's "okay" is not evidence for a specific number you can quote from the client; do not output a client deadline in that case.
- If the client restates it ("ok, 12 days works"), quote the client's words.

## Who does what (`role` field)
- `client_supplies`: the client will provide something ("we'll send the menu and photos") → slot `content`.
- `provider_does`: the client asks the freelancer to do a task ("you write the captions, set up the categories") → slot `responsibilities` (or `features`/`scope` when it is product functionality or a count).
- Split a list into separate items when the parts belong to different roles or slots. "We'll send photos and logo; you write descriptions and upload 30 products" → client_supplies photos, client_supplies logo, provider_does write descriptions, scope "30 products" with provider_does upload.
