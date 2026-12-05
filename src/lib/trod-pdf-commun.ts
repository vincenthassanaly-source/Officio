// Briques communes au remplissage des PDF du TROD (angine, cystite) : lecture des
// modèles et du tampon, écriture de texte, croix dans les cases, fusion.
//
// Les PDF d'origine (assets/trod/) servent de fond : on y écrit le texte, on y
// dessine les croix et on y pose l'image du tampon, sans rien recréer. Toutes les
// coordonnées sont en points PDF, origine en haut à gauche de la page.
//
// Module serveur : lit les fichiers sur le disque (voir outputFileTracingIncludes
// dans next.config.ts).

import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { PDFDocument, rgb, type PDFFont, type PDFPage } from 'pdf-lib'

export type Point = readonly [number, number]

export const ENCRE = rgb(0.05, 0.1, 0.35)

function cheminAsset(nom: string): string {
  return join(process.cwd(), 'assets', 'trod', nom)
}

export async function lireModele(nom: string): Promise<PDFDocument> {
  return PDFDocument.load(await readFile(cheminAsset(nom)))
}

// Extrait une page d'un modèle de plusieurs pages (index à partir de 0) dans un
// nouveau document : plus fiable que de supprimer les autres pages du modèle.
export async function extrairePage(nom: string, index: number): Promise<PDFDocument> {
  const source = await lireModele(nom)
  const doc = await PDFDocument.create()
  const [page] = await doc.copyPages(source, [index])
  doc.addPage(page)
  return doc
}

// Texte sans les caractères que la police standard ne sait pas écrire.
export function sur(police: PDFFont, texte: string): string {
  let sortie = ''
  for (const c of texte.replace(/[\r\n\t]+/g, ' ')) {
    try {
      police.encodeText(c)
      sortie += c
    } catch {
      sortie += '?'
    }
  }
  return sortie
}

export function ecrire(page: PDFPage, police: PDFFont, texte: string, x: number, baseline: number, taille = 10) {
  if (!texte) return
  page.drawText(sur(police, texte), {
    x,
    y: page.getHeight() - baseline,
    size: taille,
    font: police,
    color: ENCRE,
  })
}

// Écrit sur une seule ligne en réduisant la taille jusqu'à tenir dans la largeur.
export function ecrireAjuste(
  page: PDFPage,
  police: PDFFont,
  texte: string,
  x: number,
  baseline: number,
  largeur: number,
  taille = 10,
  tailleMin = 5.5
) {
  if (!texte) return
  let t = taille
  while (t > tailleMin && police.widthOfTextAtSize(sur(police, texte), t) > largeur) t -= 0.25
  ecrire(page, police, texte, x, baseline, t)
}

// Découpe un texte en lignes qui tiennent dans une largeur.
export function decouper(police: PDFFont, texte: string, taille: number, largeur: number): string[] {
  const lignes: string[] = []
  for (const paragraphe of texte.split(/\r?\n/)) {
    let ligne = ''
    for (const mot of paragraphe.split(' ')) {
      const essai = ligne ? `${ligne} ${mot}` : mot
      if (police.widthOfTextAtSize(sur(police, essai), taille) > largeur && ligne) {
        lignes.push(ligne)
        ligne = mot
      } else {
        ligne = essai
      }
    }
    lignes.push(ligne)
  }
  return lignes
}

// Croix dans une case dont on donne le centre.
export function cocher(page: PDFPage, [cx, cy]: Point, demi = 3.4, epaisseur = 1.3) {
  const x = cx
  const y = page.getHeight() - cy
  const trait = { thickness: epaisseur, color: ENCRE }
  page.drawLine({ start: { x: x - demi, y: y - demi }, end: { x: x + demi, y: y + demi }, ...trait })
  page.drawLine({ start: { x: x - demi, y: y + demi }, end: { x: x + demi, y: y - demi }, ...trait })
}

// Rectangle blanc : efface les pointillés ou un libellé avant de réécrire dessus.
export function blanchir(page: PDFPage, x0: number, y0: number, x1: number, y1: number) {
  page.drawRectangle({
    x: x0,
    y: page.getHeight() - y1,
    width: x1 - x0,
    height: y1 - y0,
    color: rgb(1, 1, 1),
  })
}

// Pose l'image du tampon dans un cadre (x, y = coin haut gauche), en conservant
// ses proportions : elle prend la plus grande taille qui tient, alignée à gauche.
export async function poserTampon(
  doc: PDFDocument,
  page: PDFPage,
  cadre: { x: number; y: number; largeur: number; hauteur: number }
) {
  const image = await doc.embedPng(await readFile(cheminAsset('tampon.png')))
  const echelle = Math.min(cadre.largeur / image.width, cadre.hauteur / image.height)
  const largeur = image.width * echelle
  const hauteur = image.height * echelle
  page.drawImage(image, {
    x: cadre.x,
    y: page.getHeight() - cadre.y - hauteur,
    width: largeur,
    height: hauteur,
  })
  return { largeur, hauteur }
}

// Réunit plusieurs PDF en un seul, dans l'ordre donné.
export async function fusionner(sources: Uint8Array[]): Promise<Uint8Array> {
  const dossier = await PDFDocument.create()
  for (const octets of sources) {
    const source = await PDFDocument.load(octets)
    const pages = await dossier.copyPages(source, source.getPageIndices())
    for (const page of pages) dossier.addPage(page)
  }
  return dossier.save()
}
