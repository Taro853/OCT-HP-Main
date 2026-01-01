
import React from 'react';
import { NewsItem } from './types';
import { FileText, Download, Calendar, Image as ImageIcon } from 'lucide-react';

interface NewsDetailModalProps {
  news: NewsItem;
}

export const NewsDetailModal: React.FC<NewsDetailModalProps> = ({ news }) => {
  return (
    <div className="max-w-4xl mx-auto animate-fade-in space-y-12">
      {/* 1. Preview Image at the Top */}
      {(news.previewImageUrl || news.pdfUrl) && (
        <div className="rounded-[2.5rem] overflow-hidden shadow-2xl bg-oct-50 border-4 border-white">
           <img src={news.previewImageUrl || news.pdfUrl} alt="Newsletter Preview" className="w-full h-auto" />
        </div>
      )}

      {/* 2. Content Section - No Sidebars */}
      <div className="bg-white p-8 md:p-16 rounded-[3rem] shadow-xl border border-oct-100">
        <header className="mb-12 border-b border-oct-100 pb-8 text-center">
          <div className="flex items-center justify-center gap-2 text-xs font-bold text-oct-400 tracking-widest mb-4 uppercase">
            <Calendar size={14} />
            <time>{news.date}</time>
          </div>
          <h2 className="text-4xl md:text-5xl font-bold text-oct-950 leading-tight mb-6">{news.title}</h2>
          
          <div className="flex flex-wrap justify-center gap-4 mt-8">
            {news.pdfUrl && (
              <a 
                href={news.pdfUrl} 
                download={news.fileName || 'newsletter.pdf'}
                className="flex items-center gap-2 bg-oct-900 text-white px-6 py-3 rounded-full text-xs font-bold hover:bg-oct-800 transition-all shadow-md"
              >
                <Download size={14}/> PDFを保存する
              </a>
            )}
            {news.previewImageUrl && (
              <a 
                href={news.previewImageUrl} 
                download={`oct_newsletter_${news.date}.png`}
                className="flex items-center gap-2 bg-white border-2 border-oct-900 text-oct-900 px-6 py-3 rounded-full text-xs font-bold hover:bg-oct-50 transition-all"
              >
                <ImageIcon size={14}/> 画像で保存する
              </a>
            )}
          </div>
        </header>

        <article className="rich-text leading-loose max-w-2xl mx-auto" dangerouslySetInnerHTML={{ __html: news.content }} />

        <div className="mt-16 pt-8 border-t border-oct-100 text-center">
          <p className="text-[10px] text-gray-400 italic">
            ※「図書館だより」のバックナンバーは、館内レファレンス・カウンターでも配布しております。
          </p>
        </div>
      </div>
    </div>
  );
};
