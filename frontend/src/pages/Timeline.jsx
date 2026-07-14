import React, { useState, useEffect } from 'react';
import { getTimeline, toggleFavourite, deletePhoto, getMemories, quickShare, buildShareableUrl } from '../services/api';
import PhotoGrid from '../components/PhotoGrid';
import Lightbox from '../components/Lightbox';
import { getThumbnailUrl } from '../services/api';
import { Cake, CheckSquare, Share2, Copy, X } from 'lucide-react';

const Timeline = () => {
  const [photos, setPhotos] = useState([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [lightboxData, setLightboxData] = useState(null);
  const [memories, setMemories] = useState([]);
  const [deleteConfirmId, setDeleteConfirmId] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Selection states
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);
  const [shareUrl, setShareUrl] = useState(null);
  const [isSharing, setIsSharing] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const fetchPhotos = async (p = 1) => {
    try {
      const res = await getTimeline(p);
      if (p === 1) setPhotos(res.data.photos);
      else setPhotos(prev => [...prev, ...res.data.photos]);
      setHasMore(p < res.data.pages);
    } catch (e) { console.error(e); }
  };

  useEffect(() => {
    fetchPhotos();
    
    // Load "This Day" memories
    getMemories().then(res => setMemories(res.data.photos)).catch(() => {});
    
    // Listen for uploads from the global panel
    const handleUpload = (e) => {
      setPhotos(prev => [e.detail, ...prev]);
    };
    window.addEventListener('photo-uploaded', handleUpload);
    return () => window.removeEventListener('photo-uploaded', handleUpload);
  }, []);

  const handleFav = async (id) => {
    try {
      const res = await toggleFavourite(id);
      setPhotos(prev => prev.map(p => p.id === id ? res.data : p));
      if (lightboxData?.id === id) setLightboxData(res.data);
    } catch (e) { console.error(e); }
  };

  const confirmDeletePhoto = async () => {
    if (!deleteConfirmId) return;
    setIsDeleting(true);
    try {
      await deletePhoto(deleteConfirmId);
      setPhotos(prev => prev.filter(p => p.id !== deleteConfirmId));
      setLightboxData(null);
      setDeleteConfirmId(null);
    } catch (e) {
      console.error(e);
      alert("Failed to delete photo.");
    }
    setIsDeleting(false);
  };

  const handlePhotoClick = (photo) => {
    if (selectionMode) {
      setSelectedIds(prev => prev.includes(photo.id) ? prev.filter(id => id !== photo.id) : [...prev, photo.id]);
    } else {
      setLightboxData(photo);
    }
  };

  const toggleSelectionMode = () => {
    if (selectionMode) {
      setSelectedIds([]);
    }
    setSelectionMode(!selectionMode);
  };

  const handleQuickShare = async () => {
    if (selectedIds.length === 0) return;
    setIsSharing(true);
    try {
      const res = await quickShare(selectedIds, null); // never expires for now
      setShareUrl(await buildShareableUrl(res.data.share_url));
      setSelectedIds([]);
      setSelectionMode(false);
    } catch (e) {
      console.error(e);
      alert("Failed to create share link");
    }
    setIsSharing(false);
  };

  const copyShareLink = () => {
    navigator.clipboard.writeText(shareUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  return (
    <div style={{ paddingBottom: '80px', maxWidth: '1400px', margin: '0 auto' }}>
      <div className="timeline-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h1 className="timeline-title">Timeline</h1>
          <span className="timeline-count">{photos.length} photos</span>
        </div>
        {photos.length > 0 && (
          <button 
            onClick={toggleSelectionMode} 
            className={`btn-secondary ${selectionMode ? 'active' : ''}`}
            style={{ background: selectionMode ? 'var(--accent-light)' : undefined, color: selectionMode ? 'var(--accent-color)' : undefined, borderColor: selectionMode ? 'var(--accent-color)' : undefined }}
          >
            <CheckSquare size={16} />
            {selectionMode ? 'Cancel Selection' : 'Select'}
          </button>
        )}
      </div>

      {/* Floating Action Bar */}
      {selectionMode && selectedIds.length > 0 && (
        <div style={{ position: 'fixed', bottom: '24px', left: '50%', transform: 'translateX(-50%)', background: 'var(--bg-surface)', border: '1px solid var(--accent-color)', borderRadius: '16px', padding: '12px 24px', boxShadow: '0 8px 32px rgba(0,0,0,0.2)', display: 'flex', alignItems: 'center', gap: '20px', zIndex: 100 }} className="animate-fade-in">
          <span style={{ fontWeight: 600, color: 'var(--accent-color)' }}>{selectedIds.length} Selected</span>
          <button onClick={handleQuickShare} disabled={isSharing} className="btn-primary" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Share2 size={16} />
            {isSharing ? 'Generating...' : 'Quick Share'}
          </button>
        </div>
      )}

      {/* Share Link Modal */}
      {shareUrl && (
        <div className="lightbox-overlay" style={{ alignItems: 'center', justifyContent: 'center', zIndex: 110 }}>
          <div className="glass-panel" style={{ padding: '30px', maxWidth: '500px', width: '100%' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
              <h2 style={{ fontSize: '1.25rem', fontWeight: 700, margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Share2 size={20} color="var(--accent-color)" /> Local Network Share Link
              </h2>
              <button onClick={() => setShareUrl(null)} style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}><X size={20} /></button>
            </div>
            <p style={{ color: 'var(--text-secondary)', marginBottom: '20px', fontSize: '0.9rem' }}>Anyone connected to your local network (Wi-Fi) can view your selected photos via this link.</p>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: '10px', padding: '12px 16px', marginBottom: '20px' }}>
              <div style={{ flex: 1, fontFamily: 'monospace', fontSize: '0.85rem', color: 'var(--text-primary)', wordBreak: 'break-all' }}>
                {shareUrl}
              </div>
            </div>
            <button onClick={copyShareLink} className="btn-primary" style={{ width: '100%', justifyContent: 'center' }}>
              <Copy size={16} />
              {copiedLink ? 'Copied to clipboard!' : 'Copy Link'}
            </button>
          </div>
        </div>
      )}

      {/* This Day / Memories Strip */}
      {memories.length > 0 && (
        <div style={{ marginBottom: '32px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '14px' }}>
            <Cake size={16} color="var(--accent-color)" />
            <span style={{ fontWeight: 600, fontSize: '0.95rem' }}>Memories — On This Day</span>
            <span style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>({memories.length})</span>
          </div>
          <div style={{ display: 'flex', gap: '12px', overflowX: 'auto', paddingBottom: '8px' }}>
            {memories.map(photo => (
              <div
                key={photo.id}
                onClick={() => setLightboxData(photo)}
                style={{
                  flexShrink: 0, width: '120px', height: '120px',
                  borderRadius: '16px', overflow: 'hidden', cursor: 'pointer',
                  background: 'var(--border-hover)', position: 'relative'
                }}
              >
                <img
                  src={getThumbnailUrl(photo.id, 'small')}
                  alt=""
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
                <div style={{
                  position: 'absolute', bottom: 0, left: 0, right: 0,
                  background: 'linear-gradient(transparent, rgba(0,0,0,0.7))',
                  padding: '10px 8px 6px',
                  fontSize: '0.65rem', color: 'white', fontWeight: 600
                }}>
                  {new Date(photo.canonical_date).getFullYear()}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {photos.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '80px 20px', marginTop: '40px', background: 'var(--bg-surface-hover)', borderRadius: '16px' }}>
          <div style={{ fontSize: '4rem', opacity: 0.5, marginBottom: '20px' }}>🖼️</div>
          <h2 style={{ fontSize: '1.5rem', fontWeight: 600, marginBottom: '10px' }}>Your vault is empty</h2>
          <p style={{ color: 'var(--text-secondary)', marginBottom: '30px' }}>Use the Upload button in the top bar to add your first photos.</p>
        </div>
      ) : (
        <PhotoGrid 
          photos={photos} 
          onPhotoClick={handlePhotoClick} 
          onFavouriteToggle={handleFav} 
          selectionMode={selectionMode}
          selectedIds={selectedIds}
        />
      )}

      {hasMore && photos.length > 0 && (
        <div style={{ marginTop: '50px', textAlign: 'center' }}>
          <button
            onClick={() => { const next = page + 1; setPage(next); fetchPhotos(next); }}
            className="btn-secondary"
          >
            Load More Photos
          </button>
        </div>
      )}

      {lightboxData && (
        <Lightbox
          photo={lightboxData}
          photos={photos}
          onClose={() => setLightboxData(null)}
          onFavouriteToggle={handleFav}
          onDelete={setDeleteConfirmId}
        />
      )}

      {deleteConfirmId && (
        <div className="lightbox-overlay" style={{ alignItems: 'center', justifyContent: 'center' }}>
          <div className="glass-panel" style={{ padding: '30px', maxWidth: '400px', width: '100%', textAlign: 'center' }}>
            <div style={{ width: '60px', height: '60px', backgroundColor: 'rgba(239,68,68,0.1)', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 20px', border: '1px solid rgba(239,68,68,0.2)' }}>
              <span style={{ fontSize: '24px' }}>🗑️</span>
            </div>
            <h2 style={{ fontSize: '1.5rem', fontWeight: 'bold', marginBottom: '10px' }}>Delete Photo?</h2>
            <p style={{ color: 'var(--text-secondary)', marginBottom: '30px' }}>This action cannot be undone. It will also be removed from any albums.</p>
            <div style={{ display: 'flex', gap: '15px', justifyContent: 'center' }}>
              <button onClick={() => setDeleteConfirmId(null)} className="btn-secondary" style={{ flex: 1 }} disabled={isDeleting}>Cancel</button>
              <button onClick={confirmDeletePhoto} className="btn-primary" style={{ flex: 1, backgroundColor: 'var(--danger-color)' }} disabled={isDeleting}>
                {isDeleting ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Timeline;
