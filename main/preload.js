const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('nexora', {
  version: '0.1.0',
  platform: process.platform,
  auth: {
    signup: (payload) => ipcRenderer.invoke('auth:signup', payload),
    login: (payload) => ipcRenderer.invoke('auth:login', payload),
    logout: () => ipcRenderer.invoke('auth:logout'),
    getSession: () => ipcRenderer.invoke('auth:getSession'),
    deleteAccount: () => ipcRenderer.invoke('auth:deleteAccount')
  },
  files: {
    pickAndUpload: () => ipcRenderer.invoke('file:pickAndUpload'),
    listUploads: () => ipcRenderer.invoke('file:listUploads'),
    download: (itemId) => ipcRenderer.invoke('file:download', itemId),
    delete: (itemId) => ipcRenderer.invoke('file:delete', itemId),
    listDownloads: () => ipcRenderer.invoke('file:listDownloads'),
    setPremium: (itemId, isPremiumFlag) => ipcRenderer.invoke('file:setPremium', itemId, isPremiumFlag)
  },
  folders: {
    pickAndUploadFolders: () => ipcRenderer.invoke('folder:pickAndUploadFolders'),
    pickAndUploadZip: () => ipcRenderer.invoke('folder:pickAndUploadZip'),
    downloadAsFolder: (itemId) => ipcRenderer.invoke('folder:downloadAsFolder', itemId),
    downloadAsZip: (itemId) => ipcRenderer.invoke('folder:downloadAsZip', itemId),
    downloadByIdAsFolder: (folderId) => ipcRenderer.invoke('folder:downloadByIdAsFolder', folderId),
    downloadByIdAsZip: (folderId) => ipcRenderer.invoke('folder:downloadByIdAsZip', folderId)
  },
  credentials: {
    list: () => ipcRenderer.invoke('credentials:list'),
    save: (payload) => ipcRenderer.invoke('credentials:save', payload),
    delete: (name) => ipcRenderer.invoke('credentials:delete', name)
  },
  search: {
    portal: (portalType) => ipcRenderer.invoke('search:portal', portalType),
    folderChildren: (folderId, portalType) => ipcRenderer.invoke('search:folderChildren', folderId, portalType)
  },
  settings: {
    getProfile: () => ipcRenderer.invoke('settings:getProfile'),
    changePassword: (payload) => ipcRenderer.invoke('settings:changePassword', payload),
    getPurchases: () => ipcRenderer.invoke('settings:getPurchases')
  },
  subscription: {
    status: () => ipcRenderer.invoke('subscription:status'),
    purchase: (planKey) => ipcRenderer.invoke('subscription:purchase', planKey),
    cancel: () => ipcRenderer.invoke('subscription:cancel')
  },
  archive: {
    status: () => ipcRenderer.invoke('archive:status'),
    setPassword: (payload) => ipcRenderer.invoke('archive:setPassword', payload),
    changePassword: (payload) => ipcRenderer.invoke('archive:changePassword', payload),
    pickAndUpload: (category) => ipcRenderer.invoke('archive:pickAndUpload', category),
    listCategory: (category) => ipcRenderer.invoke('archive:listCategory', category),
    counts: () => ipcRenderer.invoke('archive:counts'),
    archiveItem: (itemId) => ipcRenderer.invoke('archive:archiveItem', itemId),
    unarchiveItem: (itemId) => ipcRenderer.invoke('archive:unarchiveItem', itemId),
    lockItem: (itemId) => ipcRenderer.invoke('archive:lockItem', itemId),
    unlockItem: (itemId, password) => ipcRenderer.invoke('archive:unlockItem', itemId, password),
    deleteItem: (itemId) => ipcRenderer.invoke('archive:deleteItem', itemId),
    downloadFile: (itemId) => ipcRenderer.invoke('archive:downloadFile', itemId),
    downloadFolderAsFolder: (itemId) => ipcRenderer.invoke('archive:downloadFolderAsFolder', itemId),
    downloadFolderAsZip: (itemId) => ipcRenderer.invoke('archive:downloadFolderAsZip', itemId)
  },
  apps: {
    pickAndUpload: (payload) => ipcRenderer.invoke('apps:pickAndUpload', payload),
    getDetails: (itemId) => ipcRenderer.invoke('apps:getDetails', itemId),
    updateMetadata: (itemId, metadata) => ipcRenderer.invoke('apps:updateMetadata', itemId, metadata),
    download: (itemId, mode) => ipcRenderer.invoke('apps:download', itemId, mode)
  },
  shell: {
    showItemInFolder: (fullPath) => ipcRenderer.invoke('shell:showItemInFolder', fullPath),
    openPath: (fullPath) => ipcRenderer.invoke('shell:openPath', fullPath)
  }
});

