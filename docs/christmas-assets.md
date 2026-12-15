# Christmas level: asset choices

Four options were proposed for each category; these are the ones picked on 14 December 2026. "Generated" means a
picture from FLUX.1-schnell (Apache-2.0) that still has to be turned into a 3D model.

| # | Category | Picked | Source and licence | Still to do |
|---|---|---|---|---|
| 1 | Snowy village | A, log cabins | Kenney Holiday Kit 2.0, CC0 | Render the sprites; Santa's house as a larger cabin from the same pieces |
| 2 | Icy lake | B, pale dusted ice | Generated texture | Smooth the bank. The lake edge and the skate marks must stay readable on ice this pale: darker marks, a shadow under the bank |
| 3 | Snowy forest | A, chunky spruces | Kenney Holiday Kit 2.0, CC0 | Render the sprites |
| 4 | Mr Owl's Santa hat | A, classic, tip flopped over | Modelled for the game | Put it on the rig, with bones for the pompom |
| 4 | Mr Owl's body | No armour, sword or shield in this level: the real plush toy, from the photo supplied on 2026-12-14 (ivory fur with brownish roots, smooth white face, small bead eyes, plump orange beak and felt feet, big blunt ears that must stay visible beside the hat), plus the hat | The photo redrawn standing up with FLUX.2 Klein 4B (Apache-2.0) on this Mac | 3D without the hat, then a rig. In the duel Mr Owl fences with a candy cane. On 2026-12-15 the beak was made 30% smaller (`BEAK` in `tools/christmas3d/owl_sprites.py`) and the beak TRELLIS made, a white ball standing out of the face, pressed back into it (`FACE_Y`) |
| 5 | Elves and Trixie | A, classic; Trixie ginger with a green hat and a candy cane | Generated | Done. Trixie is rigged in `tools/christmas3d/fight_sprites.py`; her cane is in her hand |
| 6 | Polar bears | A, standing, red scarf | Generated | Done |
| 7 | Huskies | B, the free husky made chunky | Quaternius on Poly Pizza (`wcWiuEqwzq`), CC0; keeps its walk and gallop | Done: pricked ears, red harness with a bell |
| 8 | Reindeer | D, Nordic blanket and fairy lights | Generated | Done |
| 9 | Santa Claus | A, classic | Generated | Done |
| 10 | Penguin tourists | A, photographer, with one camera instead of two | Generated | Done |
| 11 | Sleigh | C, dog-sled with fur | Generated | Done: its rope end goes first |
| 11 | Presents | Boxes from the village kit | Kenney Holiday Kit 2.0, CC0 | Render the sprites |
| 12 | Snowball fight screen | B, snow fort from the side | Generated | Done: painted again without elves, who are sprites |
| 13 | Fencing screen | B, Santa's front steps | Generated | Done |
| 14 | Music | A, sleigh bells: `www/assets/music/christmas-sleighbells.mp3` for the village; G, sleigh gallop: `christmas-duel.mp3` for the candy-cane duel (2026-12-15) | Four samples made with ACE-Step 1.5 (MIT) on this Mac (sleigh bells, music box, highlander fiddles, sneaky elves) and four with Stable Audio on the `stabilityai/stable-audio-3` Space (celesta waltz, jazz trio, sleigh gallop, folk winter) | Done; the other six were dropped |
| 15 | Forest animals | Fox, squirrel, robin, crow and jay from Chislehurst Bears | Fox: Quaternius, CC0 (`Bc97C66HKi` on Poly Pizza). Squirrel: "SQUIRREL" by Danni Bittman, CC-BY 3.0 (`1-x1WzixbjR`), rigged and animated. Birds: "Animated Bird, Pigeon" by dudecon, CC-BY 4.0 (Sketchfab `797d27b68af3453e865149435df6aa30`), reshaped and recoloured | Done: `tools/christmas3d/render_animals.sh`. The authors are credited on the launch screen and in the README. The woodpecker was left out: these spruces show no trunk to tap on |

Rules for the fight screens: the question and its answers sit in a bar below the scene, the elves hold no words,
and the answer alone decides whether the snowball hits.

## The fight scenes

Painted with FLUX.1-schnell at 1280 x 720 (Santa's room 1024 x 768) and saved as JPEG. Places in the fort picture are
written down in `XmasFights.SPOTS`: a new picture needs new ones.

| File | Seed | Prompt |
|---|---|---|
| `iso/fights/fort.jpg` | 7, cropped to (240, 122, 1264, 698) and enlarged | wide side view of an empty snow castle on the right side with a long low crenellated snow wall, two round snow towers, red flags, flat snow field on the left, snowy spruce forest and dark blue evening sky behind, painterly cartoon illustration for a children's game, blue hour dusk light, warm glowing lanterns, soft edges, deserted, nobody there, no people, no elves, no characters, no animals, no text, no letters, no signature, no user interface |
| `iso/fights/steps.jpg`, `backdrops/village_steps_1.jpg` (its middle) | first pick | side view stage for a duel: the snowy front steps and porch of Santa's big wooden house with the door open and warm light pouring out, empty, nobody there, painterly cartoon illustration for a children's game, blue hour dusk light, warm glowing lanterns, soft edges, no text, no letters, no user interface |
| `backdrops/village_santa_1.jpg` | 39 | the empty cosy living room of Santa Claus in a log cabin, big stone fireplace with a crackling fire and stockings, decorated Christmas tree, red armchair to one side, woven rug on the wide wooden floor, snowy window, painterly cartoon illustration for a children's game, blue hour dusk light, warm glowing lanterns, soft edges, deserted, nobody there, no people, no elves, no characters, no animals, no text, no letters, no signature, no user interface |

`iso/victory-christmas.jpg` is Santa's room with everybody's sprites put into it. The figures come from
`tools/christmas3d/render_fights.sh`.

The Kenney kit was downloaded from its OpenGameArt listing; its `License.txt` says CC0.
