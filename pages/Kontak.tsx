import React from 'react';
import { Link } from 'react-router-dom';
import { Phone, MapPin, Mail, Clock, Camera } from 'lucide-react';
import WhatsAppLink from '../components/WhatsAppLink';
import { useSEO } from '../hooks/useSEO';

const Kontak: React.FC = () => {
  useSEO({
    title: 'Konsultasi Service & Perbaikan Kasur',
    description: 'Konsultasi service dan perbaikan kasur di Klinik Matras by SANO CARE: kirim foto kasur via WhatsApp atau kunjungi workshop kami di Pancoran Mas, Depok.',
    path: '/kontak',
  });
  return (
    <div className="pb-24">
      <section className="bg-bg-surface text-white py-20">
        <div className="container mx-auto px-6 text-center">
          <h1 className="text-4xl md:text-5xl font-extrabold mb-4">Konsultasi Service &amp; Perbaikan Kasur</h1>
          <p className="text-slate-300 text-lg">Ceritakan kondisi kasur Anda. Kirim foto lewat WhatsApp agar kami dapat membantu menilai apakah perlu diperbaiki atau di-upgrade.</p>
        </div>
      </section>

      <div className="container mx-auto px-6 -mt-10">
        <div className="bg-white dark:bg-bg-dark rounded-3xl shadow-2xl overflow-hidden border border-slate-100 dark:border-slate-800">
           <div className="grid grid-cols-1 lg:grid-cols-2">
              <div className="p-10 lg:p-16 bg-primary text-white">
                 <h2 className="text-3xl font-bold mb-8">Informasi Kontak</h2>
                 <p className="mb-10 text-blue-100">Silakan hubungi kami melalui WhatsApp untuk respon cepat, atau kunjungi workshop kami. Sertakan foto kasur, keluhan yang dirasakan, dan berat badan pengguna agar rekomendasi lebih tepat. Lihat juga <Link to="/klinik-matras" className="underline font-semibold">layanan service kasur &amp; springbed</Link> dan <Link to="/pricelist" className="underline font-semibold">daftar harga</Link>.</p>
                 <div className="space-y-8">
                    <div className="flex items-start gap-4">
                       <div className="w-12 h-12 rounded-full bg-white/20 flex items-center justify-center shrink-0"><MapPin size={24} /></div>
                       <div><h4 className="font-bold text-lg mb-1">Alamat</h4><p className="text-blue-100">Jl. Raya Keadilan, Gg Asrama Polri, No. 81, RT 5/12, Pancoran Mas, Kota Depok, Jawa Barat</p></div>
                    </div>
                    <div className="flex items-start gap-4">
                       <div className="w-12 h-12 rounded-full bg-white/20 flex items-center justify-center shrink-0"><Phone size={24} /></div>
                       <div><h4 className="font-bold text-lg mb-1">Telepon / WhatsApp</h4><p className="text-blue-100">0851 8728 3900</p></div>
                    </div>
                    <div className="flex items-start gap-4">
                       <div className="w-12 h-12 rounded-full bg-white/20 flex items-center justify-center shrink-0"><Mail size={24} /></div>
                       <div><h4 className="font-bold text-lg mb-1">Email</h4><p className="text-blue-100">sanocareofficial@gmail.com</p></div>
                    </div>
                    <div className="flex items-start gap-4">
                       <div className="w-12 h-12 rounded-full bg-white/20 flex items-center justify-center shrink-0"><Clock size={24} /></div>
                       <div><h4 className="font-bold text-lg mb-1">Jam Operasional</h4><p className="text-blue-100">Senin - Jumat: 08:00 - 17:00</p><p className="text-blue-100">Sabtu: 08:00 - 15:00</p></div>
                    </div>
                 </div>
              </div>
              <div className="p-10 lg:p-16 bg-white dark:bg-bg-dark">
                 <h2 className="text-3xl font-bold text-slate-900 dark:text-white mb-4">Konsultasi Gratis</h2>
                 <p className="text-slate-600 dark:text-slate-300 mb-8">Foto kasur dan cerita keluhannya lebih cepat dinilai lewat WhatsApp. Satu tombol, chat langsung terbuka dengan tim Klinik Matras.</p>
                 <WhatsAppLink
                   message="Halo Sano, saya ingin konsultasi service kasur. Saya kirim foto kondisi kasurnya."
                   eventLabel="Kontak WA - Konsultasi"
                   buttonId="kontak-konsultasi-wa"
                   placement="cta"
                   className="w-full bg-primary hover:bg-primary-dark text-white font-bold py-4 rounded-lg shadow-lg hover:shadow-xl transition-all flex items-center justify-center gap-2"
                 >
                   <Camera size={20} /> Kirim Foto Kasur via WhatsApp
                 </WhatsAppLink>
              </div>
           </div>
        </div>
        <div className="mt-12 h-96 w-full rounded-3xl overflow-hidden shadow-lg">
           <iframe src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d507510.411991499!2d106.20719207343748!3d-6.403652099999994!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x2e69e914bf9be9ef%3A0x20b7a81c2eee9782!2sKLINIK%20MATRAS%20by%20SANO%20CARE!5e0!3m2!1sen!2sid!4v1766639164800!5m2!1sen!2sid" width="100%" height="100%" style={{ border: 0 }} allowFullScreen loading="lazy" referrerPolicy="no-referrer-when-downgrade" title="Map Location" className="filter grayscale hover:grayscale-0 transition-all duration-500"></iframe>
        </div>
      </div>
    </div>
  );
};

export default Kontak;
