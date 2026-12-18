# Privacy Policy

Channel Office is a program that runs only on the user's own computer. It has no server and the developer receives no data.

## What it accesses

When the user connects a YouTube channel, Channel Office asks Google for permission to:

- upload videos, thumbnails and captions to the channel (`youtube.upload`),
- read and update the channel's own settings and videos (`youtube.force-ssl`): banner, description, keywords, watermark, video list and statistics.

It only uses these permissions for actions the user approves.

## What it stores

- The Google sign-in tokens are saved in a file on the user's own computer (`~/.channel-office/`), outside the project. They are never uploaded anywhere and never written to project files.
- Channel names, ids, video lists and statistics are saved as files on the user's own computer.

## What it shares

Nothing. Channel Office does not send YouTube or Google data to the developer or to any third party. Data goes only between the user's computer and Google's YouTube API.

## Revoking access

The user can remove access at any time at https://myaccount.google.com/permissions or by deleting the files in `~/.channel-office/`.

## Contact

Open an issue at https://github.com/celikkalper/channel-office/issues

---

# Gizlilik Politikası (Türkçe özet)

Channel Office yalnızca kullanıcının kendi bilgisayarında çalışır; sunucusu yoktur ve geliştiriciye hiçbir veri gitmez. Google izin anahtarları kullanıcının bilgisayarında (`~/.channel-office/`) saklanır, hiçbir yere gönderilmez. Veriler yalnızca kullanıcının bilgisayarı ile Google'ın YouTube API'si arasında dolaşır. Erişim, https://myaccount.google.com/permissions adresinden istenildiği zaman kaldırılabilir.
