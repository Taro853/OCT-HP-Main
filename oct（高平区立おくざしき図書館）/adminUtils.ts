
import { db } from './firebase';
import { collection, addDoc, updateDoc, deleteDoc, doc, setDoc } from 'firebase/firestore';

export interface Template {
  label: string;
  html: string;
  isInline?: boolean;
}

export const RICH_TEXT_TEMPLATES: Template[] = [
  { label: '大見出し', html: '<h2>大見出しを入力</h2>', isInline: false },
  { label: '中見出し', html: '<h3>中見出しを入力</h3>', isInline: false },
  { label: '注釈', html: '<span class="rt-note">注釈テキストを入力（ここをクリックして編集）</span>', isInline: false },
  { label: '引用', html: '<blockquote>引用文をここに入力します。段落を分けて記載することも可能です。</blockquote>', isInline: false },
  { label: '太字', html: '<b>強調したいテキスト</b>', isInline: true },
  { label: '赤字', html: '<span class="rt-text-red">重要な赤文字テキスト</span>', isInline: true },
  { label: '青字', html: '<span class="rt-text-blue">強調したい青文字テキスト</span>', isInline: true },
  { label: '黄マーカー', html: '<span class="rt-marker-yellow">ハイライトしたいテキスト</span>', isInline: true },
  { label: '桃マーカー', html: '<span class="rt-marker-pink">ハイライトしたいテキスト</span>', isInline: true },
  { label: '標準BOX', html: '<div class="rt-box-normal"><p>標準的なテキストボックスです。</p></div>', isInline: false },
  { label: '情報BOX', html: '<div class="rt-box-info"><p>こちらに周知したい情報を入力してください。</p></div>', isInline: false },
  { label: '重要BOX', html: '<div class="rt-box-important"><p>こちらに重要な警告や注意事項を入力してください。</p></div>', isInline: false },
  { label: 'メモBOX', html: '<div class="rt-box-memo"><p>補足情報やメモなどを入力する緑色のボックスです。</p></div>', isInline: false },
  { label: 'チェックBOX', html: '<div class="rt-box-check"><p>確認事項やチェックリストを入力する黄色のボックスです。</p></div>', isInline: false },
  { label: '区切り線', html: '<hr />', isInline: false },
];

/**
 * RICH_TEXT_TOOLS used specifically in AdminFeatureTab for textarea-based editing
 */
export const RICH_TEXT_TOOLS = [
  { label: '見出し', tagStart: '<h2>', tagEnd: '</h2>', bg: 'bg-oct-900', color: 'text-white' },
  { label: '太字', tagStart: '<b>', tagEnd: '</b>', bg: 'bg-white', color: 'text-oct-900' },
  { label: 'マーカー', tagStart: '<span class="rt-marker-yellow">', tagEnd: '</span>', bg: 'bg-yellow-100', color: 'text-yellow-800' },
  { label: '赤字', tagStart: '<span class="rt-text-red">', tagEnd: '</span>', bg: 'bg-red-50', color: 'text-red-600' },
  { label: '標準BOX', tagStart: '<div class="rt-box-normal"><p>', tagEnd: '</p></div>', bg: 'bg-white', color: 'text-gray-700' },
  { label: '情報BOX', tagStart: '<div class="rt-box-info"><p>', tagEnd: '</p></div>', bg: 'bg-blue-50', color: 'text-blue-700' },
  { label: '重要BOX', tagStart: '<div class="rt-box-important"><p>', tagEnd: '</p></div>', bg: 'bg-red-50', color: 'text-red-700' },
];

export const createItem = async (collectionName: string, data: any) => {
  const docRef = await addDoc(collection(db, collectionName), data);
  return docRef.id;
};

export const updateItem = async (collectionName: string, id: string, data: any) => {
  await updateDoc(doc(db, collectionName, id), data);
};

export const removeItem = async (collectionName: string, id: string) => {
  if (confirm('本当に削除しますか？')) {
    await deleteDoc(doc(db, collectionName, id));
  }
};

/**
 * Inserts a tag at the end of the current content and saves to Firestore.
 * Used for simple textarea formatting in the AdminFeatureTab.
 */
export const insertTag = async (
  currentValue: string,
  field: string,
  collectionName: string,
  docId: string,
  tagStart: string,
  tagEnd: string,
  isWholeDoc: boolean,
  data: any
) => {
  const newValue = currentValue + '\n' + tagStart + 'テキスト' + tagEnd;
  if (isWholeDoc) {
    await setDoc(doc(db, collectionName, docId), { ...data, [field]: newValue });
  } else {
    await updateDoc(doc(db, collectionName, docId), { [field]: newValue });
  }
};

/**
 * Compresses an image file using Canvas.
 * @param file Original File object
 * @param maxWidth Max width for the image (default 1920)
 * @param quality Jpeg quality (0 to 1, default 0.8)
 * @returns Promise resolving to a compressed Blob
 */
export const compressImage = async (file: File, maxWidth = 1920, quality = 0.8): Promise<Blob> => {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.src = objectUrl;
    
    img.onload = () => {
      const canvas = document.createElement('canvas');
      let width = img.width;
      let height = img.height;

      // Calculate new dimensions
      if (width > maxWidth) {
        height = (height * maxWidth) / width;
        width = maxWidth;
      }

      canvas.width = width;
      canvas.height = height;
      
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        URL.revokeObjectURL(objectUrl);
        reject(new Error('Canvas context failed'));
        return;
      }
      
      ctx.drawImage(img, 0, 0, width, height);
      
      canvas.toBlob((blob) => {
        URL.revokeObjectURL(objectUrl);
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error('Compression failed'));
        }
      }, 'image/jpeg', quality); // Force JPEG for better compression
    };

    img.onerror = (err) => {
      URL.revokeObjectURL(objectUrl);
      reject(err);
    };
  });
};
