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

Nothing. Framecrew does not send YouTube or Google data to the developer or to any third party. Data goes only between the user's computer and Google's YouTube API.

While the office is open it asks GitHub a few times a day which version is the newest. Nothing about the user is sent with that question (GitHub sees the IP address, as with any visit). `"updateCheck": false` in `workspace/office.config.json` turns it off.

## Revoking access

The user can remove access at any time at https://myaccount.google.com/permissions or by deleting the files in `~/.channel-office/`.

## Contact

Open an issue at https://github.com/celikkalper/framecrew/issues

---

# Gizlilik Politikası (Türkçe özet)

Framecrew yalnızca kullanıcının kendi bilgisayarında çalışır; sunucusu yoktur ve geliştiriciye hiçbir veri gitmez. Google izin anahtarları kullanıcının bilgisayarında (`~/.channel-office/`) saklanır, hiçbir yere gönderilmez. Veriler yalnızca kullanıcının bilgisayarı ile Google'ın YouTube API'si arasında dolaşır. Ofis açıkken günde birkaç kez GitHub'a en yeni sürümü sorar; bu sırada kullanıcıya ait bilgi gönderilmez ve `workspace/office.config.json` içinde `"updateCheck": false` ile kapatılabilir. Erişim, https://myaccount.google.com/permissions adresinden istenildiği zaman kaldırılabilir.
