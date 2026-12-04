-- Ketua Pengawal can now confirm a draft week. Rewrites only the sentences seeded by 014, so edited guides are left alone.
update tbl_panduan set kandungan = replace(kandungan::text,
  'pengawal tidak nampak sehingga Admin mengesahkannya.',
  'pengawal tidak nampak sehingga Ketua atau Admin mengesahkannya.')::jsonb
where slug = 'isi-salin';
update tbl_panduan set kandungan = replace(replace(kandungan::text,
  'Ketua :: maklumkan Admin (di luar sistem).', 'Ketua :: tekan Sahkan jadual supaya pengawal nampak tugasan.'),
  'Admin :: semak dan tekan Sahkan.', 'Admin :: semak jadual.')::jsonb
where slug = 'tutorial-jadual';
update tbl_panduan set kandungan = replace(kandungan::text,
  'Tidak boleh :: sahkan atau kunci jadual,',
  'Boleh :: sahkan jadual draf supaya pengawal nampak tugasan.","Tidak boleh :: kunci atau buka kunci jadual,')::jsonb
where slug = 'peranan-ketua';
