import type { Metadata } from 'next'; import './globals.css';
export const metadata: Metadata={title:'Certify — Local Certificate Studio',description:'Local certificate creation and Gmail API delivery'};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en"><body>{children}</body></html>}
