import { redirect } from 'next/navigation'

// L'ancienne page du module : le TROD angine vit désormais dans la page « TROD »,
// onglet Angine.
export default function TrodAnginePage() {
  redirect('/trod')
}
