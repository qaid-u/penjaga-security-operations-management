-- Admins can now reset passwords. Rewrites only the sentences seeded by 014, so edited guides are left alone.
update tbl_panduan set kandungan = replace(kandungan::text,
  'Akaun tidak boleh dipadam dan kata laluan tidak boleh ditetapkan semula di sini.',
  'Akaun tidak boleh dipadam. Jika pengguna lupa kata laluan, tekan Set semula kata laluan pada akaun itu.')::jsonb
where slug = 'pengguna';
update tbl_panduan set kandungan = replace(kandungan::text,
  'Lupa kata laluan :: tiada tetapan semula dalam sistem; hubungi pentadbir.',
  'Lupa kata laluan :: hubungi Pentadbir Sistem untuk kata laluan sementara.')::jsonb
where slug = 'masalah-log-masuk';
