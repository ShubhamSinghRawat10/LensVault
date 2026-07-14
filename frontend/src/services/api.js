import axios from 'axios';

const stripTrailingSlash = (value = '') => value.replace(/\/+$/, '');
const configuredPublicAppUrl = stripTrailingSlash(import.meta.env.VITE_PUBLIC_APP_URL || '');
const isLoopbackHostname = (hostname = '') =>
  hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1';
const isPrivateIpv4 = (value = '') =>
  /^10\./.test(value) ||
  /^192\.168\./.test(value) ||
  /^172\.(1[6-9]|2\d|3[0-1])\./.test(value);

const rankLanIp = (ipAddress = '') => {
  if (/^192\.168\./.test(ipAddress)) return 0;
  if (/^10\./.test(ipAddress)) return 1;
  if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(ipAddress)) return 2;
  return 3;
};

const pickBestLanIp = (ipAddresses = []) =>
  [...new Set(ipAddresses)]
    .filter(isPrivateIpv4)
    .sort((left, right) => rankLanIp(left) - rankLanIp(right))[0] || null;

const extractPrivateIpv4s = (candidate = '') =>
  [...candidate.matchAll(/\b(\d{1,3}(?:\.\d{1,3}){3})\b/g)]
    .map((match) => match[1])
    .filter(isPrivateIpv4);

const discoverBrowserLanIp = async () => {
  if (typeof window === 'undefined') {
    return null;
  }

  const RTCPeerConnectionCtor =
    window.RTCPeerConnection ||
    window.webkitRTCPeerConnection ||
    window.mozRTCPeerConnection;

  if (!RTCPeerConnectionCtor) {
    return null;
  }

  return new Promise((resolve) => {
    const foundIps = new Set();
    let settled = false;
    let peerConnection = null;
    let timeoutId = null;

    const finish = () => {
      if (settled) {
        return;
      }

      settled = true;

      if (timeoutId) {
        window.clearTimeout(timeoutId);
      }

      if (peerConnection) {
        peerConnection.onicecandidate = null;
        peerConnection.close();
      }

      resolve(pickBestLanIp([...foundIps]));
    };

    try {
      peerConnection = new RTCPeerConnectionCtor({ iceServers: [] });
      peerConnection.createDataChannel('lensvault-lan-discovery');
      peerConnection.onicecandidate = (event) => {
        if (event.candidate?.candidate) {
          extractPrivateIpv4s(event.candidate.candidate).forEach((ipAddress) => foundIps.add(ipAddress));
        }

        if (!event.candidate) {
          finish();
        }
      };

      peerConnection.createOffer()
        .then((offer) => peerConnection.setLocalDescription(offer))
        .catch(() => finish());
    } catch {
      resolve(null);
      return;
    }

    timeoutId = window.setTimeout(finish, 1200);
  });
};

const resolveApiBaseUrl = () => {
  const configuredBaseUrl = stripTrailingSlash(import.meta.env.VITE_API_URL || '');
  const isBrowser = typeof window !== 'undefined';
  const browserHostname = isBrowser ? window.location.hostname : '';
  const isLoopbackHost = isLoopbackHostname(browserHostname);

  // When the frontend dev server is opened from another device on the LAN,
  // Vite can proxy /api requests to the local backend even if port 8000 is not exposed.
  if (isBrowser && configuredBaseUrl.includes('localhost') && !isLoopbackHost) {
    return window.location.origin;
  }

  if (configuredBaseUrl && !configuredBaseUrl.includes('localhost')) {
    return configuredBaseUrl;
  }

  if (!isBrowser) {
    return configuredBaseUrl || 'http://localhost:8000';
  }

  if (isLoopbackHost) {
    return configuredBaseUrl || 'http://localhost:8000';
  }

  return `${window.location.protocol}//${window.location.hostname}:8000`;
};

const apiBaseUrl = resolveApiBaseUrl();

const buildApiUrl = (path) => {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${apiBaseUrl}${normalizedPath}`;
};

const buildApiUrlWithParams = (path, params = {}) => {
  const searchParams = new URLSearchParams();

  Object.entries(params).forEach(([key, value]) => {
    if (value !== null && value !== undefined && value !== '') {
      searchParams.append(key, value);
    }
  });

  const query = searchParams.toString();
  return buildApiUrl(query ? `${path}?${query}` : path);
};

const api = axios.create({
  baseURL: apiBaseUrl
});

let shareableOriginPromise = null;

api.interceptors.request.use(config => {
  const token = localStorage.getItem('token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  response => response,
  error => {
    if (error.response?.status === 401) {
      localStorage.removeItem('token');
      window.dispatchEvent(new Event('auth-expired'));
    }
    return Promise.reject(error);
  }
);

// Auth
export const register = (email, password) => api.post('/api/auth/register', { email, password });
export const login = (email, password) => {
  const formData = new FormData();
  formData.append('username', email);
  formData.append('password', password);
  return api.post('/api/auth/token', formData);
};
export const getMe = () => api.get('/api/auth/me');

// Photos
export const uploadPhoto = (file, onUploadProgress) => {
  const formData = new FormData();
  formData.append('file', file);
  return api.post('/api/photos/upload', formData, { onUploadProgress });
};

export const getTimeline = (page = 1, limit = 50, filter = null) => {
  const params = new URLSearchParams({ page, limit });
  if (filter) params.append('filter', filter);
  return api.get(`/api/photos/?${params}`);
};
export const getPhoto = id => api.get(`/api/photos/${id}`);
export const toggleFavourite = id => api.patch(`/api/photos/${id}/favourite`);
export const deletePhoto = id => api.delete(`/api/photos/${id}`);
export const updatePhotoMetadata = (id, data) => api.patch(`/api/photos/${id}/metadata`, data);
export const updatePhotoLocation = (id, latitude, longitude) => api.patch(`/api/photos/${id}/location`, { latitude, longitude });

// Smart Categories
export const getMemories = () => api.get('/api/photos/memories');
export const getGeotagged = () => api.get('/api/photos/geotagged');
export const getStats = () => api.get('/api/photos/stats');

// Albums
export const getAlbums = () => api.get('/api/albums/');
export const createAlbum = (name, description) => api.post('/api/albums/', { name, description });
export const getAlbum = id => api.get(`/api/albums/${id}`);
export const updateAlbum = (id, data) => api.patch(`/api/albums/${id}`, data);
export const deleteAlbum = id => api.delete(`/api/albums/${id}`);
export const addPhotoToAlbum = (albumId, photoId) => api.post(`/api/albums/${albumId}/photos`, { photo_id: photoId });
export const addPhotosToAlbum = (albumId, photoIds) => api.post(`/api/albums/${albumId}/photos`, { photo_ids: photoIds });
export const removePhotoFromAlbum = (albumId, photoId) => api.delete(`/api/albums/${albumId}/photos/${photoId}`);
export const shareAlbum = (albumId) => api.post(`/api/albums/${albumId}/share`);
export const quickShare = (photoIds, expiresInMinutes = null) => api.post('/api/albums/quick-share', { photo_ids: photoIds, expires_in_minutes: expiresInMinutes });

// Search
export const searchPhotos = query => api.get(`/api/search/?q=${encodeURIComponent(query)}`);

// URL helpers for media requested directly by the browser
export const getAuthenticatedMediaUrl = (path, params = {}) =>
  buildApiUrlWithParams(path, {
    ...params,
    token: localStorage.getItem('token')
  });

export const getThumbnailUrl = (id, size = 'medium') =>
  getAuthenticatedMediaUrl(`/api/photos/${id}/thumbnail/${size}`);

export const getOriginalUrl = id =>
  getAuthenticatedMediaUrl(`/api/photos/${id}/original`);

// Faces & People
export const getFaceClusters = () => api.get('/api/faces/clusters');
export const getPersons = () => api.get('/api/faces/persons');
export const getPersonPhotos = (personId) => api.get(`/api/faces/persons/${personId}/photos`);
export const assignCluster = (clusterId, name) => api.post(`/api/faces/clusters/${clusterId}/assign`, { name });
export const triggerClustering = () => api.post('/api/faces/cluster');
export const createMultiPersonAlbum = (personIds, albumName) =>
  api.post('/api/albums/multi-person', { person_ids: personIds, album_name: albumName });

export const getFaceImageUrl = (faceId) =>
  getAuthenticatedMediaUrl(`/api/faces/${faceId}/image`);

// Slideshow Sharing
export const generateSlideshowLink = (albumId, expiresInMinutes = null) =>
  api.post(`/api/albums/${albumId}/slideshow-share`, { expires_in_minutes: expiresInMinutes });
export const revokeSlideshowLink = (albumId) => api.delete(`/api/albums/${albumId}/slideshow-share`);
export const getSharedAlbum = (token) => api.get(`/api/albums/shared/${token}`);

// Public photo URLs (for slideshow viewer - no auth)
export const getPublicThumbnailUrl = (photoId, shareToken, size = 'large') =>
  buildApiUrlWithParams(`/api/photos/${photoId}/public/thumbnail/${size}`, {
    share_token: shareToken
  });
export const getPublicOriginalUrl = (photoId, shareToken) =>
  buildApiUrlWithParams(`/api/photos/${photoId}/public/original`, {
    share_token: shareToken
  });

export const getShareableOrigin = async () => {
  if (configuredPublicAppUrl) {
    return configuredPublicAppUrl;
  }

  if (typeof window === 'undefined') {
    return apiBaseUrl;
  }

  if (!isLoopbackHostname(window.location.hostname)) {
    return window.location.origin;
  }

  if (!shareableOriginPromise) {
    shareableOriginPromise = Promise.all([
      discoverBrowserLanIp(),
      api.get('/api/system/network')
    ])
      .then(([browserLanIp, { data }]) => {
        if (data?.public_app_url) {
          return stripTrailingSlash(data.public_app_url);
        }

        const lanIp = browserLanIp || pickBestLanIp(data?.lan_ips || []);
        if (lanIp) {
          const port = window.location.port ? `:${window.location.port}` : '';
          return `${window.location.protocol}//${lanIp}${port}`;
        }

        return window.location.origin;
      })
      .catch(() => window.location.origin);
  }

  return shareableOriginPromise;
};

export const buildShareableUrl = async (path) => {
  const origin = await getShareableOrigin();
  return new URL(path, `${stripTrailingSlash(origin)}/`).toString();
};

export default api;
