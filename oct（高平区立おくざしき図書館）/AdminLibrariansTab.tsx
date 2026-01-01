

import React, { useState, useRef } from 'react';
import { Librarian, UploadStatus } from './types';
import { Plus, Trash2, Edit2, X, Upload, Loader2, Save, User, Quote, Image as ImageIcon } from 'lucide-react';
import { createItem, updateItem, removeItem, compressImage } from './adminUtils';
import { storage } from './firebase';
import { ref, uploadBytesResumable, getDownloadURL, StorageError } from 'firebase/storage';

interface AdminLibrariansTabProps {
  librarians: Librarian[];
}

export const AdminLibrariansTab: React.FC<AdminLibrariansTabProps> = ({ librarians }) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [tempName, setTempName] = useState('');
  const [tempRole, setTempRole] = useState('');
  const [tempMessage, setTempMessage] = useState('');
  const [tempImageUrl, setTempImageUrl] = useState('');
  
  // Upload State
  const [uploadProgress, setUploadProgress] = useState<{transferred: number, total: number} | null>(null);
  const [uploadStatus, setUploadStatus] = useState<UploadStatus>('IDLE');
  const [uploadError, setUploadError] = useState<string | null>(null);
  
  const fileInputRef = useRef<HTMLInputElement>(null);

  const startEditing = (l: Librarian) => {
    setEditingId(l.id);
    setTempName(l.name);
    setTempRole(l.role);
    setTempMessage(l.message);
    setTempImageUrl(l.imageUrl);
  };

  const closeEditor = () => {
    setEditingId(null);
    setTempName('');
    setTempRole('');
    setTempMessage('');
    setTempImageUrl('');
    setUploadProgress(null);
    setUploadStatus('IDLE');
    setUploadError(null);
  };

  const handleSave = async () => {
    if (!editingId) return;

    await updateItem('librarians', editingId, {
      name: tempName,
      role: tempRole,
      message: tempMessage,
      imageUrl: tempImageUrl,
    });
    closeEditor();
  };

  const handleCreateNew = async () => {
    const newId = await createItem('librarians', { 
      name: '新規スタッフ', 
      role: '担当', 
      message: 'メッセージを入力してください...', 
      imageUrl: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?q=80&w=400' 
    });
    setEditingId(newId);
    setTempName('新規スタッフ');
    setTempRole('担当');
    setTempMessage('メッセージを入力してください...');
    setTempImageUrl('https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?q=80&w=400');
  };

  const formatBytes = (bytes: number) => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    
    // Reset to allow re-upload
    e.target.value = '';

    setUploadError(null); // Clear previous errors

    if (!storage) {
      setUploadError('ストレージ機能が有効になっていません');
      setUploadStatus('ERROR');
      return;
    }

    // Initialize progress immediately
    setUploadStatus('OPTIMIZING');
    setUploadProgress({ transferred: 0, total: file.size });

    try {
      let fileToUpload: File | Blob = file;
      if (file.type.startsWith('image/')) {
        try {
          const compressedBlob = await compressImage(file);
          fileToUpload = new File([compressedBlob], file.name.replace(/\.[^/.]+$/, "") + ".jpg", { type: 'image/jpeg' });
        } catch (compErr) {
          console.warn('Compression failed, uploading original', compErr);
        }
      }

      setUploadStatus('UPLOADING');
      const storageRef = ref(storage, `librarians/${Date.now()}_${file.name}`);
      const uploadTask = uploadBytesResumable(storageRef, fileToUpload);

      uploadTask.on('state_changed', 
        (snapshot) => {
          setUploadProgress({
            transferred: snapshot.bytesTransferred,
            total: snapshot.totalBytes
          });
        },
        (error: StorageError) => {
          console.error(error);
          setUploadError(`アップロード失敗: ${error.message} (${error.code})`);
          setUploadStatus('ERROR');
          setUploadProgress(null);
        },
        async () => {
          setUploadStatus('FINALIZING');
          const url = await getDownloadURL(uploadTask.snapshot.ref);
          setTempImageUrl(url);
          setUploadProgress(null);
          setUploadStatus('IDLE');
          setUploadError(null);
        }
      );
    } catch (err: any) {
      console.error(err);
      setUploadError(`エラーが発生しました: ${err.message}`);
      setUploadStatus('ERROR');
      setUploadProgress(null);
    }
  };

  return (
    <div className="space-y-8 animate-fade-in relative">
      {/* Upload Progress Overlay */}
      {uploadStatus !== 'IDLE' && (
        <div className={`fixed bottom-4 right-4 z-[100] ${uploadStatus === 'ERROR' ? 'bg-red-700' : 'bg-oct-900'} text-white p-4 rounded-xl shadow-2xl animate-slide-up flex items-center gap-4 min-w-[280px]`}>
          {uploadStatus === 'ERROR' ? (
            <X size={24} className="shrink-0" />
          ) : (
            <Loader2 className="animate-spin shrink-0" size={24} />
          )}
          <div className="flex-1">
            <div className="text-xs font-bold mb-1 flex justify-between">
              <span>
                {uploadStatus === 'OPTIMIZING' && '画像を最適化中...'}
                {uploadStatus === 'UPLOADING' && 'アップロード中...'}
                {uploadStatus === 'FINALIZING' && '情報を保存中...'}
                {uploadStatus === 'ERROR' && 'エラーが発生しました'}
              </span>
              {uploadProgress && uploadStatus !== 'ERROR' && <span>{uploadProgress.total > 0 ? Math.round((uploadProgress.transferred / uploadProgress.total) * 100) : 0}%</span>}
            </div>
            {uploadError && <p className="text-[10px] text-red-200 mt-1 break-all">{uploadError}</p>}
            {uploadStatus !== 'ERROR' && (
              <div className="w-full bg-oct-800 rounded-full h-1.5 mb-1">
                <div 
                  className="bg-oct-300 h-1.5 rounded-full transition-all duration-300" 
                  style={{width: `${uploadProgress && uploadProgress.total > 0 ? (uploadProgress.transferred / uploadProgress.total) * 100 : 0}%`}}
                ></div>
              </div>
            )}
            {uploadProgress && uploadStatus !== 'ERROR' && (
              <div className="text-[10px] text-oct-300 text-right">
                {formatBytes(uploadProgress.transferred)} / {formatBytes(uploadProgress.total)}
              </div>
            )}
          </div>
          {uploadStatus === 'ERROR' && ( // Only show clear button on error
            <button onClick={() => { setUploadStatus('IDLE'); setUploadError(null); setUploadProgress(null); }} className="text-white ml-2 p-1 rounded-full hover:bg-white/20">
              <X size={16} />
            </button>
          )}
        </div>
      )}

      <div className="flex justify-between items-center px-4">
        <div>
          <h3 className="font-bold text-2xl text-oct-950">司書紹介管理</h3>
          <p className="text-sm text-gray-400">図書館スタッフのプロフィールを編集</p>
        </div>
        <button 
          onClick={handleCreateNew} 
          className="bg-oct-900 text-white px-8 py-4 rounded-2xl text-sm font-bold shadow-xl hover:bg-oct-800 transition-all flex items-center gap-2"
        >
          <Plus size={18}/> スタッフを追加
        </button>
      </div>

      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8 p-4">
        {librarians.map(l => (
          <div key={l.id} onClick={() => startEditing(l)} className="group bg-white p-8 rounded-[3rem] shadow-sm hover:shadow-2xl transition-all cursor-pointer flex flex-col items-center text-center relative border border-oct-100">
            <button 
              onClick={(e) => { e.stopPropagation(); removeItem('librarians', l.id); }} 
              className="absolute top-4 right-4 text-red-200 hover:text-red-500 transition-colors p-2 bg-white rounded-full shadow-sm z-10"
            >
              <Trash2 size={18} />
            </button>
            <div className="w-24 h-24 rounded-full overflow-hidden border-4 border-oct-50 shadow-md mb-4 relative z-0">
              <img src={l.imageUrl} alt={l.name} className="w-full h-full object-cover group-hover:scale-110 transition-transform" />
            </div>
            <h4 className="text-lg font-bold text-oct-900">{l.name}</h4>
            <p className="text-xs text-oct-400 font-bold uppercase tracking-widest mb-4">{l.role}</p>
            <p className="text-xs text-gray-500 line-clamp-2 italic">"{l.message}"</p>
            <div className="mt-4 pt-4 border-t border-oct-50 w-full">
              <span className="text-xs font-bold text-oct-500 flex items-center justify-center gap-2 group-hover:text-oct-800">
                <Edit2 size={12} /> クリックして編集
              </span>
            </div>
          </div>
        ))}
      </div>

      {editingId && (
        <div className="fixed inset-0 z-50 bg-oct-950/80 backdrop-blur-md flex items-center justify-center p-4" onClick={(e) => { if (e.target === e.currentTarget) closeEditor() }}>
           <div className="bg-oct-50 w-full max-w-3xl rounded-[2.5rem] shadow-2xl flex flex-col overflow-hidden animate-slide-up ring-1 ring-white/10 relative">
              
              <div className="absolute top-6 right-6 z-20">
                 <button onClick={closeEditor} className="p-3 bg-white hover:bg-gray-100 rounded-full shadow-sm text-gray-500 transition-colors">
                   <X size={20} />
                 </button>
              </div>

              <div className="p-12 overflow-y-auto max-h-[90vh]">
                 <div className="text-center mb-8">
                   <h4 className="font-bold text-2xl text-oct-950">プロフィール編集</h4>
                   <p className="text-sm text-gray-400">実際に表示されるカードデザインで編集します</p>
                 </div>

                 {/* Card Preview / Editor */}
                 <div className="bg-white p-12 rounded-[3rem] shadow-xl border border-oct-100 relative group max-w-xl mx-auto">
                    
                    {/* Image Edit */}
                    <div className="relative mb-10 w-40 h-40 mx-auto">
                      <div className="w-full h-full rounded-full overflow-hidden border-4 border-white shadow-2xl relative z-10 group-hover:border-oct-100 transition-colors">
                        {uploadStatus !== 'IDLE' ? (
                          <div className="w-full h-full bg-oct-50 flex items-center justify-center">
                            <Loader2 className="animate-spin text-oct-500" size={32} />
                          </div>
                        ) : tempImageUrl ? (
                          <img src={tempImageUrl} className="w-full h-full object-cover" alt="Preview" />
                        ) : (
                          <div className="w-full h-full bg-oct-50 flex items-center justify-center text-oct-300"><User size={40}/></div>
                        )}
                      </div>
                      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-48 h-48 bg-oct-50 rounded-full blur-2xl -z-0"></div>
                      
                      <button 
                         onClick={() => fileInputRef.current?.click()} 
                         disabled={uploadStatus !== 'IDLE'}
                         className="absolute bottom-0 right-0 bg-oct-900 text-white p-3 rounded-full shadow-lg hover:scale-110 transition-transform z-20"
                         title="写真を変更"
                      >
                         {uploadStatus !== 'IDLE' ? <Loader2 className="animate-spin" size={16}/> : <ImageIcon size={16}/>}
                      </button>
                      <input type="file" ref={fileInputRef} accept="image/*" className="hidden" onChange={handleFileUpload} />
                    </div>

                    {/* Text Fields */}
                    <div className="text-center space-y-4">
                       <div className="relative">
                         <input 
                           value={tempName} 
                           onChange={e => setTempName(e.target.value)} 
                           className="w-full text-center text-3xl font-bold text-oct-900 bg-transparent outline-none placeholder-oct-200 border-b border-transparent focus:border-oct-200 focus:bg-oct-50/50 rounded-lg py-1 transition-all"
                           placeholder="氏名を入力"
                         />
                       </div>
                       <div className="relative">
                         <input 
                           value={tempRole} 
                           onChange={e => setTempRole(e.target.value)} 
                           className="w-full text-center text-sm font-bold text-oct-400 uppercase tracking-widest bg-transparent outline-none placeholder-oct-200 border-b border-transparent focus:border-oct-200 focus:bg-oct-50/50 rounded-lg py-1 transition-all"
                           placeholder="役職 / 担当"
                         />
                       </div>
                       
                       <div className="relative pt-8 border-t border-oct-50 mt-8">
                          <Quote className="text-oct-100 absolute top-4 left-1/2 -translate-x-1/2 -translate-y-1/2 rotate-180" size={40} />
                          <textarea 
                            value={tempMessage} 
                            onChange={e => setTempMessage(e.target.value)} 
                            className="w-full text-center text-gray-500 italic leading-loose relative z-10 bg-transparent outline-none resize-none h-32 p-2 border border-transparent focus:border-oct-100 focus:bg-oct-50/30 rounded-2xl transition-all"
                            placeholder="メッセージを入力..."
                          />
                       </div>
                    </div>
                 </div>

                 <div className="mt-8 flex justify-center">
                    <button onClick={handleSave} className="bg-oct-900 text-white px-12 py-4 rounded-2xl font-bold shadow-xl hover:bg-oct-800 transition-all flex items-center gap-2">
                       <Save size={18} /> 変更を保存
                    </button>
                 </div>
              </div>
           </div>
        </div>
      )}
    </div>
  );
};