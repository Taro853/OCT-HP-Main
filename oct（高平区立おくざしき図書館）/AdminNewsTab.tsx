

import React, { useState, useRef, useEffect } from 'react';
import { NewsItem, Book, UploadStatus } from './types';
import { 
  Plus, Trash2, Edit2, X, Book as BookIcon, Search, ChevronRight, Code, Eye, Save, Image as ImageIcon, FileText, Upload, Loader2, Settings
} from 'lucide-react';
import { createItem, updateItem, removeItem, RICH_TEXT_TEMPLATES, Template, compressImage } from './adminUtils';
import { storage } from './firebase';
import { ref, uploadBytesResumable, getDownloadURL } from 'firebase/storage';

interface AdminNewsTabProps {
  news: NewsItem[];
  books?: Book[];
}

export const AdminNewsTab: React.FC<AdminNewsTabProps> = ({ news, books = [] }) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [tempTitle, setTempTitle] = useState('');
  const [tempDate, setTempDate] = useState('');
  const [tempContent, setTempContent] = useState('');
  
  const [tempPdfUrl, setTempPdfUrl] = useState('');
  const [tempPreviewUrl, setTempPreviewUrl] = useState('');
  const [tempFileName, setTempFileName] = useState('');
  
  const [showBookSearch, setShowBookSearch] = useState(false);
  const [bookSearchTerm, setBookSearchTerm] = useState('');
  const [editorMode, setEditorMode] = useState<'visual' | 'code'>('visual');
  
  // Upload State
  const [uploadProgress, setUploadProgress] = useState<{transferred: number, total: number} | null>(null);
  const [uploadStatus, setUploadStatus] = useState<UploadStatus>('IDLE');
  const [uploadError, setUploadError] = useState<string | null>(null); // New state for error message
  
  // Selection Logic
  const [savedRange, setSavedRange] = useState<Range | null>(null);
  
  const visualEditorRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const pdfInputRef = useRef<HTMLInputElement>(null);
  const bodyImageInputRef = useRef<HTMLInputElement>(null);

  const startEditing = (item: NewsItem) => {
    setEditingId(item.id);
    setTempTitle(item.title);
    setTempDate(item.date);
    setTempContent(item.content);
    setTempPdfUrl(item.pdfUrl || '');
    setTempPreviewUrl(item.previewImageUrl || '');
    setTempFileName(item.fileName || '');
    setEditorMode('visual');
    setSavedRange(null);
  };

  const closeEditor = () => {
    setEditingId(null);
    setTempTitle('');
    setTempDate('');
    setTempContent('');
    setTempPdfUrl('');
    setTempPreviewUrl('');
    setTempFileName('');
    setUploadProgress(null);
    setUploadStatus('IDLE');
    setUploadError(null); // Clear error on editor close
  };

  const handleSave = async () => {
    if (!editingId) return;
    
    let contentToSave = tempContent;
    if (editorMode === 'visual' && visualEditorRef.current) {
      contentToSave = visualEditorRef.current.innerHTML;
    }

    await updateItem('news', editingId, {
      title: tempTitle,
      date: tempDate,
      content: contentToSave,
      pdfUrl: tempPdfUrl,
      previewImageUrl: tempPreviewUrl,
      fileName: tempFileName
    });
    closeEditor();
  };

  const saveSelection = () => {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && visualEditorRef.current && visualEditorRef.current.contains(sel.anchorNode)) {
      setSavedRange(sel.getRangeAt(0));
    }
  };

  const restoreSelection = () => {
    const sel = window.getSelection();
    if (visualEditorRef.current) {
        visualEditorRef.current.focus();
        if (sel && savedRange) {
            sel.removeAllRanges();
            sel.addRange(savedRange);
        }
    }
  };

  const formatBytes = (bytes: number) => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>, type: 'pdf' | 'image') => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';

    setUploadError(null); // Clear previous errors
    
    if (!storage) {
      setUploadError('ストレージが初期化されていません。リロードして再度お試しください。');
      setUploadStatus('ERROR');
      return;
    }

    try {
      setUploadStatus('OPTIMIZING');
      setUploadProgress({ transferred: 0, total: file.size });

      let fileToUpload: File | Blob = file;
      if (type === 'image' && file.type.startsWith('image/')) {
        try {
          const compressedBlob = await compressImage(file);
          fileToUpload = new File([compressedBlob], file.name.replace(/\.[^/.]+$/, "") + ".jpg", { type: 'image/jpeg' });
        } catch (compErr: any) {
          console.warn('Compression failed, using original', compErr);
        }
      }

      setUploadStatus('UPLOADING');
      const storageRef = ref(storage, `uploads/${Date.now()}_${file.name}`);
      const uploadTask = uploadBytesResumable(storageRef, fileToUpload);

      uploadTask.on('state_changed', 
        {
          next: (snapshot) => {
            setUploadProgress({
              transferred: snapshot.bytesTransferred,
              total: snapshot.totalBytes
            });
          },
          error: (error) => {
            console.error("Upload error:", error);
            setUploadError(`アップロード失敗: ${error.message} (ストレージ設定、CORS、権限を確認してください)`);
            setUploadStatus('ERROR');
            setUploadProgress(null);
          },
          complete: async () => {
            setUploadStatus('FINALIZING');
            const url = await getDownloadURL(uploadTask.snapshot.ref);
            if (type === 'pdf') {
              setTempPdfUrl(url);
              setTempFileName(file.name);
            } else {
              setTempPreviewUrl(url);
            }
            setUploadProgress(null);
            setUploadStatus('IDLE');
            setUploadError(null); // Clear error on success
          }
        }
      );
    } catch (err: any) {
      console.error(err);
      setUploadError(`エラーが発生しました: ${err.message}`);
      setUploadStatus('ERROR');
      setUploadProgress(null);
    }
  };

  const handleBodyImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = ''; 

    setUploadError(null); // Clear previous errors

    if (!storage) {
      setUploadError('ストレージが初期化されていません');
      setUploadStatus('ERROR');
      return;
    }

    try {
      setUploadStatus('OPTIMIZING');
      setUploadProgress({ transferred: 0, total: file.size });

      let fileToUpload: File | Blob = file;
      if (file.type.startsWith('image/')) {
        try {
          const compressedBlob = await compressImage(file);
          fileToUpload = new File([compressedBlob], file.name.replace(/\.[^/.]+$/, "") + ".jpg", { type: 'image/jpeg' });
        } catch (compErr) {
          console.warn('Compression failed', compErr);
        }
      }

      setUploadStatus('UPLOADING');
      const storageRef = ref(storage, `content_images/${Date.now()}_${file.name}`);
      const uploadTask = uploadBytesResumable(storageRef, fileToUpload);

      uploadTask.on('state_changed', 
        {
          next: (snapshot) => {
            setUploadProgress({
              transferred: snapshot.bytesTransferred,
              total: snapshot.totalBytes
            });
          },
          error: (error) => {
            console.error("Body image upload error:", error);
            setUploadError(`画像の挿入に失敗しました: ${error.message}`);
            setUploadStatus('ERROR');
            setUploadProgress(null);
          },
          complete: async () => {
            setUploadStatus('FINALIZING');
            const url = await getDownloadURL(uploadTask.snapshot.ref);
            const imgHtml = `<img src="${url}" class="rt-image" alt="挿入画像" />`;
            
            if (editorMode === 'visual' && visualEditorRef.current) {
                restoreSelection();
                document.execCommand('insertHTML', false, imgHtml + '<p><br></p>');
                setTempContent(visualEditorRef.current.innerHTML);
                saveSelection();
            } else {
                setTempContent(prev => prev + imgHtml);
            }
            setUploadProgress(null);
            setUploadStatus('IDLE');
            setUploadError(null);
          }
        }
      );
    } catch (err: any) {
      console.error(err);
      setUploadError(`エラーが発生しました: ${err.message}`);
      setUploadStatus('ERROR');
      setUploadProgress(null);
    }
  };

  const insertTemplate = (template: Template) => {
    if (editorMode === 'visual' && visualEditorRef.current) {
      restoreSelection();
      document.execCommand('insertHTML', false, template.html + (template.isInline ? '' : '<p><br></p>'));
      setTempContent(visualEditorRef.current.innerHTML);
      saveSelection();
    } else if (editorMode === 'code') {
      setTempContent(prev => prev + template.html);
    }
  };

  const triggerBodyImageUpload = () => {
    saveSelection();
    bodyImageInputRef.current?.click();
  };

  const openBookSearch = () => {
    saveSelection();
    setShowBookSearch(true);
  };

  const insertBookCard = (book: Book) => {
    const bookHtml = `
      <div class="embedded-book-card" contenteditable="false">
        <div class="book-icon"><svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"></path><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"></path></svg></div>
        <div class="book-info">
          <div class="book-title">${book.title}</div>
          <div class="book-meta"><span>${book.author}</span><span class="book-location">📍 ${book.location || '書庫'}</span></div>
        </div>
      </div><p><br></p>`;
    
    if (editorMode === 'visual' && visualEditorRef.current) {
        restoreSelection();
        document.execCommand('insertHTML', false, bookHtml);
        setTempContent(visualEditorRef.current.innerHTML);
        saveSelection();
    } else {
        setTempContent(prev => prev + bookHtml);
    }
    setShowBookSearch(false);
  };

  useEffect(() => {
    if (editorMode === 'visual' && visualEditorRef.current) {
      visualEditorRef.current.innerHTML = tempContent;
    }
  }, [editorMode, editingId]);

  const handleVisualInput = () => {
    if (visualEditorRef.current) {
      setTempContent(visualEditorRef.current.innerHTML);
      saveSelection();
    }
  };

  const handleCreateNew = async () => {
    const today = new Date().toISOString().split('T')[0];
    const newId = await createItem('news', { 
      date: today, 
      title: '新規図書館だより', 
      content: '<p>ここから文章を入力してください...</p>',
      pdfUrl: '',
      previewImageUrl: '',
      fileName: ''
    });
    setEditingId(newId);
    setTempTitle('新規図書館だより');
    setTempDate(today);
    setTempContent('<p>ここから文章を入力してください...</p>');
    setTempPdfUrl('');
    setTempPreviewUrl('');
    setTempFileName('');
    setEditorMode('visual');
  };

  return (
    <div className="space-y-8 animate-fade-in relative">
      {/* Upload Progress Overlay */}
      {uploadStatus !== 'IDLE' && (
        <div className={`fixed bottom-4 right-4 z-[100] ${uploadStatus === 'ERROR' ? 'bg-red-700' : 'bg-oct-900'} text-white p-4 rounded-xl shadow-2xl animate-slide-up flex items-center gap-4 min-w-[300px]`}>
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
          <h3 className="font-bold text-2xl text-oct-950">図書館だより管理</h3>
          <p className="text-sm text-gray-400">PDFや画像の配布、広報記事の作成</p>
        </div>
        <button 
          onClick={handleCreateNew} 
          className="bg-oct-900 text-white px-8 py-4 rounded-2xl text-sm font-bold shadow-xl hover:bg-oct-800 transition-all flex items-center gap-2"
        >
          <Plus size={18}/> 新しく作成
        </button>
      </div>

      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8 p-4">
        {news.map(item => (
          <div key={item.id} onClick={() => startEditing(item)} className="group bg-white border border-oct-100 p-8 rounded-[3rem] shadow-sm hover:shadow-2xl transition-all cursor-pointer flex flex-col min-h-[220px]">
            <div className="flex justify-between items-start mb-6">
              <span className="text-[10px] text-oct-500 font-bold bg-oct-50 px-4 py-1.5 rounded-full">{item.date}</span>
              <button onClick={(e) => { e.stopPropagation(); removeItem('news', item.id); }} className="text-red-200 hover:text-red-500 transition-colors p-2"><Trash2 size={18} /></button>
            </div>
            <h4 className="text-xl font-bold text-oct-950 font-serif flex-1 leading-tight">{item.title}</h4>
            <div className="flex items-center gap-2 text-oct-500 text-xs font-bold uppercase tracking-widest mt-4">
              <Edit2 size={14} /> 編集する
            </div>
          </div>
        ))}
      </div>

      {editingId && (
        <div className="fixed inset-0 z-50 bg-oct-950/80 backdrop-blur-md flex items-center justify-center p-2 lg:p-6" onClick={(e) => { if (e.target === e.currentTarget) closeEditor() }}>
           <div className="bg-oct-50 w-full h-full max-w-[95vw] rounded-[2rem] shadow-2xl flex flex-col md:flex-row overflow-hidden animate-scale-up ring-1 ring-white/10">
              
              {/* Left Sidebar: Settings */}
              <div className="hidden md:flex w-80 bg-white border-r border-oct-100 flex-col shrink-0 z-20 overflow-y-auto">
                 <div className="p-6 border-b border-oct-50">
                    <h4 className="font-bold text-oct-900 flex items-center gap-2 mb-1"><Settings size={16}/> 文書設定</h4>
                    <p className="text-[10px] text-gray-400">基本情報と添付ファイル</p>
                 </div>
                 
                 <div className="p-6 space-y-8 flex-1">
                    <div>
                       <label className="block text-xs font-bold text-oct-400 mb-2 uppercase tracking-widest">Date</label>
                       <input 
                         type="date"
                         value={tempDate}
                         onChange={e => setTempDate(e.target.value)}
                         className="w-full p-3 rounded-xl bg-oct-50 border border-oct-100 outline-none focus:border-oct-400 font-mono text-sm"
                       />
                    </div>

                    {/* Image Upload */}
                    <div>
                       <label className="block text-xs font-bold text-oct-400 mb-2 uppercase tracking-widest flex items-center gap-2">
                         <ImageIcon size={14}/> Cover Image
                       </label>
                       <div className="space-y-3">
                         <div className="aspect-[4/3] bg-oct-50 rounded-xl border-2 border-dashed border-oct-200 flex items-center justify-center overflow-hidden relative group">
                           {uploadStatus !== 'IDLE' && !tempPreviewUrl && (
                             <div className="absolute inset-0 bg-white/80 z-20 flex items-center justify-center">
                               <Loader2 className="animate-spin text-oct-500" size={32} />
                             </div>
                           )}
                           {tempPreviewUrl ? (
                             <>
                               <img src={tempPreviewUrl} className="w-full h-full object-cover" alt="Preview" />
                               <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                                 <button onClick={() => setTempPreviewUrl('')} className="text-white p-2 rounded-full bg-white/20 hover:bg-white/40"><Trash2 size={20}/></button>
                               </div>
                             </>
                           ) : (
                             <ImageIcon className="text-oct-200" size={32} />
                           )}
                         </div>
                         <input type="file" ref={fileInputRef} accept="image/*" className="hidden" onChange={(e) => handleFileUpload(e, 'image')} />
                         <button 
                           onClick={() => fileInputRef.current?.click()} 
                           disabled={uploadStatus !== 'IDLE'} 
                           className="w-full py-2 bg-oct-100 text-oct-700 rounded-lg text-xs font-bold hover:bg-oct-200 transition-colors flex items-center justify-center gap-2"
                         >
                           {uploadStatus !== 'IDLE' ? <Loader2 className="animate-spin" size={14} /> : <Upload size={14} />} 画像を設定
                         </button>
                       </div>
                    </div>

                    {/* PDF Upload */}
                    <div>
                       <label className="block text-xs font-bold text-oct-400 mb-2 uppercase tracking-widest flex items-center gap-2">
                         <FileText size={14}/> Attachment
                       </label>
                       <div className="bg-oct-50 p-4 rounded-xl border border-oct-100 space-y-3 relative">
                         {uploadStatus !== 'IDLE' && !tempPdfUrl && (
                             <div className="absolute inset-0 bg-white/80 z-20 flex items-center justify-center rounded-xl">
                               <Loader2 className="animate-spin text-oct-500" size={24} />
                             </div>
                         )}
                         <div className="flex items-center gap-3 overflow-hidden">
                           <div className="w-8 h-8 rounded-lg bg-red-100 text-red-500 flex items-center justify-center shrink-0"><FileText size={16}/></div>
                           <div className="flex-1 min-w-0">
                             <p className="text-xs font-bold text-gray-700 truncate">{tempFileName || 'ファイル未選択'}</p>
                             <p className="text-[10px] text-gray-400 truncate">{tempPdfUrl ? 'アップロード済' : 'PDF形式'}</p>
                           </div>
                         </div>
                         <input type="file" ref={pdfInputRef} accept=".pdf" className="hidden" onChange={(e) => handleFileUpload(e, 'pdf')} />
                         <button 
                           onClick={() => pdfInputRef.current?.click()} 
                           disabled={uploadStatus !== 'IDLE'} 
                           className="w-full py-2 border border-oct-200 bg-white text-gray-600 rounded-lg text-xs font-bold hover:border-oct-400 transition-colors"
                         >
                           ファイルを選択
                         </button>
                         <input 
                            value={tempFileName}
                            onChange={e => setTempFileName(e.target.value)}
                            placeholder="表示ファイル名"
                            className="w-full text-[10px] bg-transparent border-b border-oct-200 py-1 outline-none focus:border-oct-400"
                         />
                       </div>
                    </div>
                 </div>

                 {/* Action Buttons */}
                 <div className="p-6 border-t border-oct-100 flex flex-col gap-3">
                    <button onClick={handleSave} className="w-full py-4 bg-oct-900 text-white rounded-xl font-bold shadow-lg hover:bg-oct-800 transition-all flex items-center justify-center gap-2">
                      <Save size={18} /> 保存して閉じる
                    </button>
                    <button onClick={closeEditor} className="w-full py-3 bg-white text-gray-500 border border-oct-200 rounded-xl font-bold hover:bg-gray-50 transition-colors">
                      キャンセル
                    </button>
                 </div>
              </div>

              {/* Main Editor Area */}
              <div className="flex-1 flex flex-col h-full bg-oct-50/50 relative overflow-hidden min-w-0">
                 
                 {/* Floating Toolbar */}
                 <div className="sticky top-0 left-0 right-0 z-10 bg-white/80 backdrop-blur-md border-b border-oct-100 p-2 flex items-center justify-between px-6">
                    <div className="flex items-center gap-1 overflow-x-auto no-scrollbar py-1 mask-linear-fade">
                       <span className="text-[10px] font-bold text-oct-300 uppercase tracking-wider mr-2 hidden sm:inline">Tools</span>
                       {RICH_TEXT_TEMPLATES.map(t => (
                         <button key={t.label} onMouseDown={(e) => e.preventDefault()} onClick={() => insertTemplate(t)} className="whitespace-nowrap px-3 py-1.5 hover:bg-oct-100 rounded-lg text-[10px] font-bold text-oct-700 border border-transparent hover:border-oct-200 transition-all">{t.label}</button>
                       ))}
                       <div className="w-[1px] h-6 bg-oct-200 mx-2"></div>
                       
                       {/* Image Upload for Content */}
                       <input type="file" ref={bodyImageInputRef} accept="image/*" className="hidden" onChange={handleBodyImageUpload} />
                       <button onClick={triggerBodyImageUpload} disabled={uploadStatus !== 'IDLE'} className="p-2 hover:bg-oct-100 rounded-lg text-oct-600 flex items-center gap-1" title="画像を挿入">
                          {uploadStatus !== 'IDLE' ? <Loader2 className="animate-spin" size={16}/> : <ImageIcon size={16} />}
                       </button>

                       <button onClick={openBookSearch} className="p-2 hover:bg-oct-100 rounded-lg text-oct-600" title="蔵書引用"><BookIcon size={16} /></button>
                    </div>
                    
                    <div className="flex bg-oct-100 p-1 rounded-lg shrink-0 ml-2">
                      <button onClick={() => setEditorMode('visual')} className={`px-3 py-1.5 rounded-md text-[10px] font-bold flex items-center gap-1 transition-all ${editorMode === 'visual' ? 'bg-white shadow-sm text-oct-900' : 'text-oct-500'}`}><Eye size={12}/> <span className="hidden sm:inline">View</span></button>
                      <button onClick={() => setEditorMode('code')} className={`px-3 py-1.5 rounded-md text-[10px] font-bold flex items-center gap-1 transition-all ${editorMode === 'code' ? 'bg-white shadow-sm text-oct-900' : 'text-oct-500'}`}><Code size={12}/> <span className="hidden sm:inline">HTML</span></button>
                    </div>
                 </div>

                 {/* Content Canvas */}
                 <div className="flex-1 overflow-y-auto p-4 md:p-8 lg:p-12 w-full">
                    <div className="max-w-4xl mx-auto bg-white rounded-[2px] shadow-xl min-h-[900px] p-8 md:p-16 relative animate-slide-up">
                       {/* Title Input as part of the document */}
                       <input 
                         value={tempTitle} 
                         onChange={e => setTempTitle(e.target.value)} 
                         className="w-full text-3xl md:text-5xl font-bold text-oct-950 mb-12 border-none outline-none placeholder-gray-200 font-serif leading-tight bg-transparent" 
                         placeholder="タイトルを入力" 
                       />
                       
                       {/* Editor Body */}
                       <div className={`min-h-[600px] ${editorMode === 'code' ? 'hidden' : 'block'}`}>
                          <div 
                            ref={visualEditorRef} 
                            contentEditable 
                            suppressContentEditableWarning 
                            onInput={handleVisualInput} 
                            onBlur={saveSelection}
                            onMouseUp={saveSelection}
                            onKeyUp={saveSelection}
                            className="rich-text outline-none cursor-text min-h-[600px] pb-20" 
                            data-placeholder="本文をここに入力..."
                          />
                       </div>

                       {editorMode === 'code' && (
                          <textarea 
                            value={tempContent} 
                            onChange={e => setTempContent(e.target.value)} 
                            className="w-full h-[800px] font-mono text-sm text-gray-600 bg-gray-50 p-6 rounded-xl outline-none resize-none" 
                            spellCheck={false} 
                          />
                       )}
                    </div>
                    
                    {/* Mobile Only Action Buttons */}
                    <div className="md:hidden mt-8 space-y-4 pb-12">
                      <button onClick={handleSave} className="w-full py-4 bg-oct-900 text-white rounded-xl font-bold shadow-lg">保存する</button>
                      <button onClick={closeEditor} className="w-full py-4 bg-white text-gray-500 border border-oct-200 rounded-xl font-bold">閉じる</button>
                    </div>
                    
                    <div className="h-20"></div> {/* Spacer */}
                 </div>
              </div>

              {/* Book Search Modal Overlay */}
              {showBookSearch && (
                <div className="absolute inset-0 z-[70] bg-white/90 backdrop-blur-md flex items-center justify-center p-8">
                   <div className="bg-white w-full max-w-lg rounded-2xl p-8 shadow-2xl border border-oct-200 animate-slide-up">
                      <div className="flex justify-between items-center mb-6"><h4 className="font-bold text-xl text-oct-900 font-serif">蔵書カードを選択</h4><button onClick={() => setShowBookSearch(false)}><X size={24}/></button></div>
                      <input placeholder="検索キーワードを入力..." className="w-full pl-4 pr-4 py-3 border border-oct-200 rounded-xl mb-6 outline-none focus:border-oct-500 transition-all" value={bookSearchTerm} onChange={e => setBookSearchTerm(e.target.value)} />
                      <div className="max-h-[300px] overflow-y-auto space-y-2">
                         {books.filter(b => b.title.includes(bookSearchTerm)).map(b => (
                           <div key={b.id} onClick={() => insertBookCard(b)} className="p-4 bg-oct-50 hover:bg-oct-100 rounded-xl cursor-pointer flex items-center gap-4 transition-all border border-transparent hover:border-oct-200">
                              <BookIcon size={18} className="text-oct-500"/><span className="text-sm font-bold truncate text-oct-900">{b.title}</span>
                           </div>
                         ))}
                      </div>
                   </div>
                </div>
              )}
           </div>
        </div>
      )}
    </div>
  );
};