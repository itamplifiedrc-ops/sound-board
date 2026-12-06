# 🎉 Event Soundboard

Soundboard para sa mga event ng mga bata at charity event. May 92 built-in na tunog na naka-ayos ayon sa bahagi ng programa, at puwede kang magdagdag ng sarili mong sound effects.

## Paano buksan
I-double-click ang **index.html**. Bubukas ito sa Chrome o Edge. Hindi kailangan ng internet.

1. Hintaying matapos ang loading (mga 5 segundo).
2. Pindutin ang **▶ Simulan**.
3. Pindutin ang kahit anong button. Tutunog agad ito.

## Bakit walang delay
- Inihahanda sa memory ang lahat ng tunog **bago** magsimula. Pag-pindot, wala nang hinihintay.
- Tumutunog sa unang dampi ng mouse o daliri (pointer down), hindi sa pag-bitaw.
- Awtomatikong tinatanggal ang katahimikan sa simula ng bawat tunog, pati sa mga in-upload mong MP3.
- Pinananatiling gising ang audio device para hindi maputol ang unang tunog.

**Mahalaga:** Gumamit ng speaker na naka-kable (AUX, USB o HDMI). Ang Bluetooth speaker ay may sariling delay (0.1 hanggang 0.3 segundo) na hindi kayang ayusin ng kahit anong website.

## Mga kategorya
Pagbubukas · Palakpakan · Laro at Paligsahan · Panalo at Parangal · Nakakatawa · Mahika at Sorpresa · Kalikasan at Hayop · Paglipat at Anunsyo · Selebrasyon · Pagtatapos · Sarili Kong Tunog

## Pagdagdag ng sariling tunog
- **＋ Magdagdag ng Tunog** → mag-upload ng MP3, WAV, M4A o OGG (puwedeng marami nang sabay), o i-drag lang ang file sa page.
- **🎙️ Mag-record ng Boses** → i-record ang sariling announcement, hal. "Palakpakan natin sila!"
- Puwedeng piliin kung saang kategorya ilalagay. Ang ✎ ay para palitan ang pangalan, emoji, kategorya at lakas ng tunog, o para burahin.
- Naka-save ang mga ito sa browser. Para ilipat sa ibang computer: ⚙️ → **I-export**, tapos **I-import** sa kabilang computer.

Libreng sound effects: [Pixabay](https://pixabay.com/sound-effects/), [Mixkit](https://mixkit.co/free-sound-effects/), at [Freesound](https://freesound.org/) (piliin ang CC0).

## Shortcut keys
| Key | Gawa |
|---|---|
| `Esc` / `Space` | Ihinto ang LAHAT ng tunog |
| `1`–`9`, `0` | Unang 10 paborito (★) |
| `/` | Maghanap |

Ang mahahabang tunog (3 segundo pataas) ay naihihinto kapag pinindot ulit.

## Mga file
- `index.html`: ang page
- `css/style.css`: design
- `js/synth.js`: lahat ng built-in na tunog (gawa sa code, walang copyright)
- `js/engine.js`: audio engine (pre-render at instant na pag-play)
- `js/store.js`: storage ng sariling tunog (IndexedDB)
- `js/app.js`: mga button, paborito, upload, recording, at backup
