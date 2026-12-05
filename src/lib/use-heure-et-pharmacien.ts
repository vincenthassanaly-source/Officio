'use client'

import { useEffect, useRef } from 'react'

const CLE_PHARMACIEN = 'officio-trod-pharmacien'

function deuxChiffres(n: number): string {
  return String(n).padStart(2, '0')
}

// Fiches TROD : à l'ouverture, propose l'heure du jour et le dernier nom de
// pharmacien saisi sur cet appareil quand ils ne sont pas encore renseignés ;
// mémorise ensuite le nom saisi pour la fiche suivante. L'initialisation ne se
// fait qu'une fois : l'heure et le nom corrigés à la main ne sont plus écrasés.
export function useHeureEtPharmacien(
  heure: string,
  pharmacien: string,
  surInitialisation: (heure: string, pharmacien: string) => void
) {
  const fait = useRef(false)

  useEffect(() => {
    if (fait.current) return
    fait.current = true
    if (heure && pharmacien) return
    const maintenant = new Date()
    let memorise = ''
    try {
      memorise = localStorage.getItem(CLE_PHARMACIEN) ?? ''
    } catch {
      // Stockage indisponible (navigation privée) : pas de nom proposé.
    }
    surInitialisation(`${deuxChiffres(maintenant.getHours())}:${deuxChiffres(maintenant.getMinutes())}`, memorise)
    // Une seule fois, à l'ouverture de la fiche.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const nom = pharmacien.trim()
    if (!nom) return
    try {
      localStorage.setItem(CLE_PHARMACIEN, nom)
    } catch {
      // Sans effet : la fiche garde le nom.
    }
  }, [pharmacien])
}
