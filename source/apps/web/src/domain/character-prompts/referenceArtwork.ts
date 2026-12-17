import beigeWaistcoat from './reference-images/beige-waistcoat-generated.webp'
import roseRibbon from './reference-images/rose-ribbon-generated.webp'
import blueKnit from './reference-images/blue-knit-generated.webp'
import whiteShirt from './reference-images/white-shirt-generated.webp'
import charcoalGlasses from './reference-images/charcoal-glasses-generated.webp'
import ashHoodie from './reference-images/ash-hoodie-generated.webp'
import sandyStreet from './reference-images/sandy-street-generated.webp'
import blackSuit from './reference-images/black-suit-generated.webp'
import gothicChains from './reference-images/gothic-chains-generated.webp'
import redGoldCourt from './reference-images/red-gold-court-generated.webp'
import silverCasual from './reference-images/silver-casual-generated.webp'
import type { CharacterPart } from './catalog'

export type ArtworkView = CharacterPart | 'look'
type Region = readonly [x: number, y: number, width: number, height: number]
export type ReferenceArtwork = {
  url: string
  width: number
  height: number
  regions: Record<ArtworkView, Region>
}

const width = 1672
const height = 941

function artwork(url: string, outfitStart: number, face: Region, hair: Region): ReferenceArtwork {
  return {
    url, width, height,
    regions: { look: [0, 0, width, height], face, hair, outfit: [outfitStart, 0, width - outfitStart, height] },
  }
}

// Crop regions follow the subjects and dividers on the generated boards.
export const referenceArtwork: Readonly<Partial<Record<string, ReferenceArtwork>>> = {
  'beige-waistcoat': artwork(beigeWaistcoat, 652, [112, 172, 490, 500], [65, 0, 560, 540]),
  'rose-ribbon': artwork(roseRibbon, 628, [134, 218, 390, 373], [64, 0, 520, 570]),
  'blue-knit': artwork(blueKnit, 643, [139, 223, 395, 376], [55, 0, 582, 938]),
  'white-shirt': artwork(whiteShirt, 657, [169, 175, 306, 409], [50, 0, 550, 505]),
  'charcoal-glasses': artwork(charcoalGlasses, 655, [150, 172, 362, 427], [43, 0, 560, 490]),
  'ash-hoodie': artwork(ashHoodie, 662, [155, 218, 353, 400], [56, 0, 545, 530]),
  'sandy-street': artwork(sandyStreet, 636, [135, 197, 365, 412], [40, 0, 565, 505]),
  'black-suit': artwork(blackSuit, 654, [149, 199, 358, 417], [47, 8, 555, 505]),
  'gothic-chains': artwork(gothicChains, 650, [168, 191, 345, 414], [35, 5, 585, 510]),
  'red-gold-court': artwork(redGoldCourt, 566, [124, 224, 293, 405], [7, 0, 548, 623]),
  'silver-casual': artwork(silverCasual, 680, [160, 186, 390, 422], [40, 0, 595, 490]),
}
