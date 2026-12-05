import { redirect } from 'next/navigation'

// Liste des TROD cystite : onglet Cystite de la page « TROD ».
export default function TrodCystitePage() {
  redirect('/trod?type=cystite')
}
