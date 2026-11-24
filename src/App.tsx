import React from 'react';
import { registerAllApps } from '@/modules/registerAll';
import { Desktop } from '@/shell/Desk/Desktop';
import { GalleryPage } from '@/gallery/GalleryPage';

registerAllApps();

export default function App(): React.ReactElement {
  const isGallery = typeof window !== 'undefined' && window.location.pathname === '/gallery';

  if (isGallery) {
    return <GalleryPage />;
  }

  return <Desktop />;
}
