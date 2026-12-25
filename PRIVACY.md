# Privacy Policy

Framecrew is a program that runs only on the user's own computer. It has no server and the developer receives no data.

## What it accesses

When the user connects a YouTube channel, Framecrew asks Google for permission to:

- upload videos, thumbnails and captions to the channel (`youtube.upload`),
- read and update the channel's own settings and videos (`youtube.force-ssl`): banner, description, keywords, watermark, video list and statistics.

It only uses these permissions for actions the user approves.

## What it stores

- The Google sign-in tokens are saved in a file on the user's own computer (`~/.channel-office/`), outside the project. They are never uploaded anywhere and never written to project files.
- Channel names, ids, video lists and statistics are saved as files on the user's own computer.

## What it shares

Framecrew does not send anything to the developer, and nothing to a third party except what the user turned on: phone notifications and posting to Instagram, both described below. YouTube data goes only between the user's computer and Google's YouTube API.

While the office is open it asks GitHub a few times a day which version is the newest. Nothing about the user is sent with that question (GitHub sees the IP address, as with any visit). `"updateCheck": false` in `workspace/office.config.json` turns it off.

## Phone notifications (off unless turned on)

If the user turns on phone notifications, the office sends short messages (channel name, video title, publish time and state, the title of a card that waits) to the open-source service [ntfy.sh](https://ntfy.sh), which passes them on to the user's phone. No account and no Google data are involved. The messages are read with a random code that is kept in `~/.channel-office/`; whoever knows the code can read them. Turning it off takes back what is still planned.

## Instagram (only when the user connects an account)

With the user's own Meta app, Framecrew reads the name and id of the connected professional account and its posting limit, and publishes the posts the user approved. The access token is saved in `~/.channel-office/instagram/` on the user's computer and sent only to Meta. Videos go straight to Meta. Meta fetches pictures from a web address, so if the user turned that on, the pictures of a post can be reached for the moment of posting at a random address through Cloudflare's tunnel service (trycloudflare.com); nothing else on the computer can. `npm run instagram -- disconnect` deletes the token; access can also be removed in Instagram under Settings > Website permissions > Apps and websites.

## Revoking access

The user can remove access at any time at https://myaccount.google.com/permissions or by deleting the files in `~/.channel-office/`.

## Contact

Open an issue at https://github.com/celikkalper/framecrew/issues

---

# Gizlilik Politikası (Türkçe özet)

Framecrew yalnızca kullanıcının kendi bilgisayarında çalışır; sunucusu yoktur ve geliştiriciye hiçbir veri gitmez. Google izin anahtarları kullanıcının bilgisayarında (`~/.channel-office/`) saklanır, hiçbir yere gönderilmez. Veriler yalnızca kullanıcının bilgisayarı ile Google'ın YouTube API'si arasında dolaşır. Ofis açıkken günde birkaç kez GitHub'a en yeni sürümü sorar; bu sırada kullanıcıya ait bilgi gönderilmez ve `workspace/office.config.json` içinde `"updateCheck": false` ile kapatılabilir. Kullanıcı telefon bildirimlerini açarsa kısa mesajlar (kanal adı, video başlığı, yayın zamanı) açık kaynaklı ntfy.sh servisi üzerinden telefonuna gider; bu özellik kapalı gelir. Kullanıcı bir Instagram hesabı bağlarsa onayladığı gönderiler kendi Meta uygulamasıyla paylaşılır; belirteç bilgisayarında kalır. Resimli gönderilerde, kullanıcı açtıysa, yalnızca o resimler paylaşım süresince Cloudflare tüneliyle rastgele bir adresten görünür. Erişim, https://myaccount.google.com/permissions adresinden istenildiği zaman kaldırılabilir.
