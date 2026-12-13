import crypto from 'node:crypto';
import type { CourseDifficulty } from '../../shared/types.ts';
import type { EduQuestDatabase } from './database.ts';

interface SeedLesson {
  slug: string;
  title: string;
  summary: string;
  estimatedMinutes: number;
}

interface SeedUnit {
  title: string;
  description: string;
  lessons: SeedLesson[];
}

interface SeedCourse {
  slug: string;
  title: string;
  description: string;
  difficulty: CourseDifficulty;
  gradeTag: string;
  units: SeedUnit[];
}

interface SeedSubject {
  slug: string;
  name: string;
  code: string;
  description: string;
  accentColor: string;
  iconKey: string;
  courses: SeedCourse[];
}

const SEED_CURRICULUM: SeedSubject[] = [
  {
    slug: 'hoa-hoc',
    name: 'Hóa học',
    code: 'CHEM',
    description:
      'Chương trình Hóa học bám sát bộ SGK Kết nối tri thức với cuộc sống (10, 11, 12) cùng chuyên đề chuyên sâu về cấu tạo chất, phản ứng và hóa hữu cơ.',
    accentColor: '#0891B2',
    iconKey: 'flask',
    courses: [
      {
        slug: 'hoa-hoc-10-kntt',
        title: 'Hóa học 10 — Kết nối tri thức với cuộc sống',
        description:
          'Nội dung mẫu minh họa bám sát mục lục SGK Hóa học 10 KNTT: cấu tạo nguyên tử, bảng tuần hoàn, liên kết hóa học, oxi hóa – khử, năng lượng và tốc độ phản ứng.',
        difficulty: 'HIGH_SCHOOL',
        gradeTag: 'Lớp 10 · SGK KNTT',
        units: [
          {
            title: 'Chương 1: Cấu tạo nguyên tử',
            description: 'Khám phá hạt nhân, nguyên tố hóa học và cấu hình electron lớp vỏ nguyên tử.',
            lessons: [
              { slug: 'bai-1-thanh-phan-cua-nguyen-tu', title: 'Bài 1. Thành phần của nguyên tử', summary: 'Tìm hiểu electron, proton, neutron và kích thước, khối lượng nguyên tử.', estimatedMinutes: 15 },
              { slug: 'bai-2-nguyen-to-hoa-hoc', title: 'Bài 2. Nguyên tố hóa học', summary: 'Số hiệu nguyên tử, số khối, đồng vị và nguyên tử khối trung bình.', estimatedMinutes: 15 },
              { slug: 'bai-3-cau-truc-lop-vo-electron', title: 'Bài 3. Cấu trúc lớp vỏ electron nguyên tử', summary: 'Orbital nguyên tử (AO), lớp và phân lớp electron, nguyên lí vững bền và quy tắc Hund.', estimatedMinutes: 20 },
              { slug: 'bai-4-on-tap-chuong-1', title: 'Bài 4. Ôn tập chương 1', summary: 'Hệ thống hóa kiến thức cấu tạo nguyên tử và bài tập vận dụng.', estimatedMinutes: 15 },
            ],
          },
          {
            title: 'Chương 2: Bảng tuần hoàn các nguyên tố hóa học',
            description: 'Quy luật biến đổi cấu hình electron, bán kính, độ âm điện và tính chất hợp chất.',
            lessons: [
              { slug: 'bai-5-cau-tao-bang-tuan-hoan', title: 'Bài 5. Cấu tạo của bảng tuần hoàn các nguyên tố hóa học', summary: 'Nguyên tắc sắp xếp ô, chu kì, nhóm nguyên tố s, p, d, f.', estimatedMinutes: 15 },
              { slug: 'bai-6-xu-huong-bien-doi-tinh-chat-nguyen-tu', title: 'Bài 6. Xu hướng biến đổi tính chất nguyên tử', summary: 'Bán kính nguyên tử, độ âm điện, tính kim loại và tính phi kim.', estimatedMinutes: 18 },
              { slug: 'bai-7-xu-huong-bien-doi-hop-chat', title: 'Bài 7. Xu hướng biến đổi thành phần và tính chất hợp chất', summary: 'Oxide cao nhất, hydroxide và tính acid – base trong một chu kì.', estimatedMinutes: 15 },
              { slug: 'bai-8-dinh-luat-tuan-hoan', title: 'Bài 8. Định luật tuần hoàn và ý nghĩa', summary: 'Mối liên hệ giữa vị trí trong bảng tuần hoàn và cấu tạo, tính chất nguyên tố.', estimatedMinutes: 15 },
              { slug: 'bai-9-on-tap-chuong-2', title: 'Bài 9. Ôn tập chương 2', summary: 'Tổng kết quy luật tuần hoàn và luyện tập định vị nguyên tố.', estimatedMinutes: 15 },
            ],
          },
          {
            title: 'Chương 3: Liên kết hóa học',
            description: 'Quy tắc octet, liên kết ion, cộng hóa trị, liên kết hydrogen và tương tác van der Waals.',
            lessons: [
              { slug: 'bai-10-quy-tac-octet', title: 'Bài 10. Quy tắc octet', summary: 'Xu hướng đạt cấu hình bền vững khí hiếm của các nguyên tử.', estimatedMinutes: 12 },
              { slug: 'bai-11-lien-ket-ion', title: 'Bài 11. Liên kết ion', summary: 'Sự tạo thành ion dương, ion âm và mạng tinh thể ion.', estimatedMinutes: 15 },
              { slug: 'bai-12-lien-ket-cong-hoa-tri', title: 'Bài 12. Liên kết cộng hóa trị', summary: 'Cặp electron dùng chung, công thức Lewis và liên kết sigma, pi.', estimatedMinutes: 20 },
              { slug: 'bai-13-lien-ket-hydrogen-van-der-waals', title: 'Bài 13. Liên kết hydrogen và tương tác van der Waals', summary: 'Ảnh hưởng của liên kết liên phân tử đến nhiệt độ sôi và độ tan.', estimatedMinutes: 15 },
              { slug: 'bai-14-on-tap-chuong-3', title: 'Bài 14. Ôn tập chương 3', summary: 'So sánh bản chất các loại liên kết hóa học.', estimatedMinutes: 15 },
            ],
          },
          {
            title: 'Chương 4: Phản ứng oxi hóa – khử',
            description: 'Số oxi hóa, chất khử, chất oxi hóa và cân bằng phương trình theo thăng bằng electron.',
            lessons: [
              { slug: 'bai-15-phan-ung-oxi-hoa-khu', title: 'Bài 15. Phản ứng oxi hóa – khử', summary: 'Xác định số oxi hóa và lập phương trình phản ứng theo phương pháp thăng bằng electron.', estimatedMinutes: 20 },
              { slug: 'bai-16-on-tap-chuong-4', title: 'Bài 16. Ôn tập chương 4', summary: 'Thực hành cân bằng phản ứng oxi hóa – khử trong thực tiễn.', estimatedMinutes: 15 },
            ],
          },
          {
            title: 'Chương 5: Năng lượng hóa học',
            description: 'Phản ứng tỏa nhiệt, thu nhiệt và biến thiên enthalpy chuẩn.',
            lessons: [
              { slug: 'bai-17-bien-thien-enthalpy', title: 'Bài 17. Biến thiên enthalpy trong các phản ứng hóa học', summary: 'Tính biến thiên enthalpy chuẩn từ nhiệt tạo thành và năng lượng liên kết.', estimatedMinutes: 20 },
              { slug: 'bai-18-on-tap-chuong-5', title: 'Bài 18. Ôn tập chương 5', summary: 'Ứng dụng nhiệt hóa học trong nhiên liệu và đời sống.', estimatedMinutes: 15 },
            ],
          },
          {
            title: 'Chương 6: Tốc độ phản ứng',
            description: 'Tốc độ trung bình, định luật tác dụng khối lượng và các yếu tố ảnh hưởng.',
            lessons: [
              { slug: 'bai-19-toc-do-phan-ung', title: 'Bài 19. Tốc độ phản ứng', summary: 'Ảnh hưởng của nồng độ, nhiệt độ, áp suất, diện tích bề mặt và chất xúc tác.', estimatedMinutes: 18 },
              { slug: 'bai-20-on-tap-chuong-6', title: 'Bài 20. Ôn tập chương 6', summary: 'Bài tập tính tốc độ và giải thích hiện tượng thực tế.', estimatedMinutes: 15 },
            ],
          },
          {
            title: 'Chương 7: Nguyên tố nhóm halogen',
            description: 'Tính chất đơn chất halogen, hydrogen halide và muối halide.',
            lessons: [
              { slug: 'bai-21-nhom-halogen', title: 'Bài 21. Nhóm halogen', summary: 'Xu hướng biến đổi tính chất vật lí và tính oxi hóa từ F2 đến I2.', estimatedMinutes: 18 },
              { slug: 'bai-22-hydrogen-halide-muoi-halide', title: 'Bài 22. Hydrogen halide và muối halide', summary: 'Tính acid của dãy HX, tính khử và nhận biết ion halide.', estimatedMinutes: 18 },
              { slug: 'bai-23-on-tap-chuong-7', title: 'Bài 23. Ôn tập chương 7', summary: 'Hệ thống hóa hóa học halogen.', estimatedMinutes: 15 },
            ],
          },
        ],
      },
      {
        slug: 'hoa-hoc-11-kntt',
        title: 'Hóa học 11 — Kết nối tri thức với cuộc sống',
        description:
          'Nội dung mẫu minh họa bám sát SGK Hóa học 11 KNTT: cân bằng hóa học, Nitrogen – Sulfur, đại cương hữu cơ, Hydrocarbon, Alcohol – Phenol và Carbonyl – Carboxylic acid.',
        difficulty: 'HIGH_SCHOOL',
        gradeTag: 'Lớp 11 · SGK KNTT',
        units: [
          {
            title: 'Chương 1: Cân bằng hóa học',
            description: 'Phản ứng thuận nghịch, hằng số cân bằng Kc, nguyên lí Le Chatelier và pH dung dịch.',
            lessons: [
              { slug: 'bai-1-khai-niem-can-bang-hoa-hoc', title: 'Bài 1. Khái niệm về cân bằng hóa học', summary: 'Trạng thái cân bằng, hằng số Kc và sự chuyển dịch cân bằng.', estimatedMinutes: 18 },
              { slug: 'bai-2-can-bang-trong-dung-dich-nuoc', title: 'Bài 2. Cân bằng trong dung dịch nước', summary: 'Sự điện li, thuyết Bronsted–Lowry, pH và chuẩn độ acid – base.', estimatedMinutes: 20 },
              { slug: 'bai-3-on-tap-chuong-1', title: 'Bài 3. Ôn tập chương 1', summary: 'Giải bài tập cân bằng và chuẩn độ dung dịch.', estimatedMinutes: 15 },
            ],
          },
          {
            title: 'Chương 2: Nitrogen – Sulfur',
            description: 'Đơn chất N2, NH3, muối ammonium, acid nitric, sulfur và sulfuric acid.',
            lessons: [
              { slug: 'bai-4-nitrogen', title: 'Bài 4. Nitrogen', summary: 'Liên kết ba bền vững và tính chất hóa học của khí nitrogen.', estimatedMinutes: 15 },
              { slug: 'bai-5-ammonia-muoi-ammonium', title: 'Bài 5. Ammonia và muối ammonium', summary: 'Cấu tạo phân tử NH3, quy trình Haber và ứng dụng phân đạm.', estimatedMinutes: 18 },
              { slug: 'bai-6-hop-chat-nitrogen-oxygen', title: 'Bài 6. Một số hợp chất của nitrogen với oxygen', summary: 'Oxide của nitrogen, hiện tượng mưa acid và tính chất HNO3.', estimatedMinutes: 18 },
              { slug: 'bai-7-sulfur-sulfur-dioxide', title: 'Bài 7. Sulfur và sulfur dioxide', summary: 'Tính chất oxi hóa – khử của S và SO2 trong công nghiệp và môi trường.', estimatedMinutes: 15 },
              { slug: 'bai-8-sulfuric-acid-muoi-sulfate', title: 'Bài 8. Sulfuric acid và muối sulfate', summary: 'Tính háo nước, tính oxi hóa mạnh của H2SO4 đặc và nhận biết ion sulfate.', estimatedMinutes: 18 },
              { slug: 'bai-9-on-tap-chuong-2', title: 'Bài 9. Ôn tập chương 2', summary: 'Tổng kết chuỗi chuyển hóa Nitrogen và Sulfur.', estimatedMinutes: 15 },
            ],
          },
          {
            title: 'Chương 3: Đại cương về hóa học hữu cơ',
            description: 'Tách biệt tinh chế, phổ hồng ngoại IR, phổ khối MS và cấu tạo phân tử hữu cơ.',
            lessons: [
              { slug: 'bai-10-hop-chat-huu-co', title: 'Bài 10. Hợp chất hữu cơ và hóa học hữu cơ', summary: 'Đặc điểm chung, phân loại nhóm chức và đọc phổ hồng ngoại IR.', estimatedMinutes: 18 },
              { slug: 'bai-11-phuong-phap-tach-biet-tinh-che', title: 'Bài 11. Phương pháp tách biệt và tinh chế hợp chất hữu cơ', summary: 'Chiết, chưng cất, kết tinh và sắc kí cột.', estimatedMinutes: 15 },
              { slug: 'bai-12-cong-thuc-phan-tu', title: 'Bài 12. Công thức phân tử hợp chất hữu cơ', summary: 'Thiết lập công thức đơn giản nhất và sử dụng phổ khối lượng MS.', estimatedMinutes: 18 },
              { slug: 'bai-13-cau-tao-hoa-hoc', title: 'Bài 13. Cấu tạo hóa học hợp chất hữu cơ', summary: 'Thuyết cấu tạo hóa học và các loại đồng phân cấu tạo.', estimatedMinutes: 18 },
              { slug: 'bai-14-on-tap-chuong-3', title: 'Bài 14. Ôn tập chương 3', summary: 'Bài tập tổng hợp xác định công thức cấu tạo từ phổ IR và MS.', estimatedMinutes: 15 },
            ],
          },
          {
            title: 'Chương 4: Hydrocarbon',
            description: 'Alkane, Alkene, Alkyne và Arene (Hydrocarbon thơm).',
            lessons: [
              { slug: 'bai-15-alkane', title: 'Bài 15. Alkane', summary: 'Danh pháp IUPAC, phản ứng thế gốc tự do và cracking.', estimatedMinutes: 18 },
              { slug: 'bai-16-hydrocarbon-khong-no', title: 'Bài 16. Hydrocarbon không no', summary: 'Đồng phân hình học cis–trans, quy tắc Markovnikov và phản ứng trùng hợp.', estimatedMinutes: 20 },
              { slug: 'bai-17-arene', title: 'Bài 17. Arene (Hydrocarbon thơm)', summary: 'Cấu trúc vòng benzene và phản ứng thế ái điện tử.', estimatedMinutes: 18 },
              { slug: 'bai-18-on-tap-chuong-4', title: 'Bài 18. Ôn tập chương 4', summary: 'Hệ thống hóa phản ứng và chuyển hóa giữa các hydrocarbon.', estimatedMinutes: 15 },
            ],
          },
          {
            title: 'Chương 5: Dẫn xuất halogen – Alcohol – Phenol',
            description: 'Tính chất hóa học đặc trưng của nhóm –X và nhóm –OH.',
            lessons: [
              { slug: 'bai-19-dan-xuat-halogen', title: 'Bài 19. Dẫn xuất halogen', summary: 'Phản ứng thủy phân và phản ứng tách HX theo quy tắc Zaitsev.', estimatedMinutes: 15 },
              { slug: 'bai-20-alcohol', title: 'Bài 20. Alcohol', summary: 'Bậc alcohol, liên kết hydrogen, phản ứng oxi hóa và tách nước.', estimatedMinutes: 18 },
              { slug: 'bai-21-phenol', title: 'Bài 21. Phenol', summary: 'Ảnh hưởng qua lại giữa vòng benzene và nhóm –OH.', estimatedMinutes: 15 },
              { slug: 'bai-22-on-tap-chuong-5', title: 'Bài 22. Ôn tập chương 5', summary: 'Phân biệt và tổng hợp dẫn xuất halogen, alcohol, phenol.', estimatedMinutes: 15 },
            ],
          },
          {
            title: 'Chương 6: Hợp chất carbonyl – Carboxylic acid',
            description: 'Aldehyde, Ketone và Carboxylic acid.',
            lessons: [
              { slug: 'bai-23-hop-chat-carbonyl', title: 'Bài 23. Hợp chất carbonyl', summary: 'Phản ứng tráng bạc Tollens, Cu(OH)2 và phản ứng tạo iodoform.', estimatedMinutes: 18 },
              { slug: 'bai-24-carboxylic-acid', title: 'Bài 24. Carboxylic acid', summary: 'Tính acid yếu và phản ứng ester hóa thuận nghịch.', estimatedMinutes: 18 },
              { slug: 'bai-25-on-tap-chuong-6', title: 'Bài 25. Ôn tập chương 6', summary: 'Hệ thống hóa hóa hữu cơ lớp 11.', estimatedMinutes: 15 },
            ],
          },
        ],
      },
      {
        slug: 'hoa-hoc-12-kntt',
        title: 'Hóa học 12 — Kết nối tri thức với cuộc sống',
        description:
          'Nội dung mẫu minh họa bám sát SGK Hóa học 12 KNTT: Ester – Lipid, Carbohydrate, Hợp chất chứa Nitrogen, Polymer, Pin điện & Điện phân, Đại cương kim loại và Phức chất.',
        difficulty: 'ADVANCED',
        gradeTag: 'Lớp 12 · SGK KNTT',
        units: [
          {
            title: 'Chương 1: Ester – Lipid',
            description: 'Cấu tạo, phản ứng thủy phân ester và công nghiệp xà phòng.',
            lessons: [
              { slug: 'bai-1-ester-lipid', title: 'Bài 1. Ester – Lipid', summary: 'Danh pháp, phản ứng xà phòng hóa và chất béo.', estimatedMinutes: 18 },
              { slug: 'bai-2-xa-phong-chat-giat-rua', title: 'Bài 2. Xà phòng và chất giặt rửa', summary: 'Cơ chế làm sạch và phân biệt xà phòng với chất giặt rửa tổng hợp.', estimatedMinutes: 15 },
              { slug: 'bai-3-on-tap-chuong-1', title: 'Bài 3. Ôn tập chương 1', summary: 'Luyện tập bài toán thủy phân ester và chất béo.', estimatedMinutes: 15 },
            ],
          },
          {
            title: 'Chương 2: Carbohydrate',
            description: 'Monosaccharide, Disaccharide và Polysaccharide.',
            lessons: [
              { slug: 'bai-4-glucose-fructose', title: 'Bài 4. Giới thiệu carbohydrate. Glucose và fructose', summary: 'Cấu trúc mạch vòng, tính chất polyalcohol và phản ứng oxi hóa.', estimatedMinutes: 18 },
              { slug: 'bai-5-saccharose-maltose', title: 'Bài 5. Saccharose và maltose', summary: 'Phản ứng thủy phân và tính chất riêng biệt của disaccharide.', estimatedMinutes: 15 },
              { slug: 'bai-6-tinh-bot-cellulose', title: 'Bài 6. Tinh bột và cellulose', summary: 'Cấu trúc mạch phân nhánh, mạch thẳng và ứng dụng vật liệu sinh học.', estimatedMinutes: 18 },
              { slug: 'bai-7-on-tap-chuong-2', title: 'Bài 7. Ôn tập chương 2', summary: 'Hệ thống hóa chuyển hóa carbohydrate.', estimatedMinutes: 15 },
            ],
          },
          {
            title: 'Chương 3: Hợp chất chứa nitrogen',
            description: 'Amine, Amino acid, Peptide, Protein và Enzyme.',
            lessons: [
              { slug: 'bai-8-amine', title: 'Bài 8. Amine', summary: 'Tính base của amine và phản ứng với nitrous acid, bromine.', estimatedMinutes: 18 },
              { slug: 'bai-9-amino-acid-peptide', title: 'Bài 9. Amino acid và peptide', summary: 'Tính lưỡng tính, điểm đẳng điện và phản ứng màu biuret.', estimatedMinutes: 20 },
              { slug: 'bai-10-protein-enzyme', title: 'Bài 10. Protein và enzyme', summary: 'Cấu trúc bậc của protein, sự đông tụ và vai trò xúc tác sinh học.', estimatedMinutes: 15 },
              { slug: 'bai-11-on-tap-chuong-3', title: 'Bài 11. Ôn tập chương 3', summary: 'Bài tập amino acid và chuỗi peptide.', estimatedMinutes: 15 },
            ],
          },
          {
            title: 'Chương 4: Polymer',
            description: 'Phản ứng trùng hợp, trùng ngưng và vật liệu polymer hiện đại.',
            lessons: [
              { slug: 'bai-12-dai-cuong-polymer', title: 'Bài 12. Đại cương về polymer', summary: 'Cấu trúc mạch polymer và phương pháp tổng hợp.', estimatedMinutes: 15 },
              { slug: 'bai-13-vat-lieu-polymer', title: 'Bài 13. Vật liệu polymer', summary: 'Chất dẻo, tơ, cao su và vật liệu composite.', estimatedMinutes: 15 },
              { slug: 'bai-14-on-tap-chuong-4', title: 'Bài 14. Ôn tập chương 4', summary: 'Tổng kết phân loại và tái chế polymer.', estimatedMinutes: 12 },
            ],
          },
          {
            title: 'Chương 5: Pin điện và điện phân',
            description: 'Thế điện cực chuẩn, pin Galvani và quy trình điện phân.',
            lessons: [
              { slug: 'bai-15-the-dien-cuc-nguon-dien', title: 'Bài 15. Thế điện cực và nguồn điện hóa học', summary: 'Cặp oxi hóa – khử, sức điện động chuẩn của pin Galvani.', estimatedMinutes: 20 },
              { slug: 'bai-16-dien-phan', title: 'Bài 16. Điện phân', summary: 'Thứ tự điện phân ở các điện cực và định luật Faraday.', estimatedMinutes: 20 },
              { slug: 'bai-17-on-tap-chuong-5', title: 'Bài 17. Ôn tập chương 5', summary: 'Luyện tập pin điện và bài toán điện phân.', estimatedMinutes: 15 },
            ],
          },
          {
            title: 'Chương 6: Đại cương về kim loại',
            description: 'Tinh thể kim loại, điều chế, hợp kim và ăn mòn kim loại.',
            lessons: [
              { slug: 'bai-18-tinh-the-kim-loai', title: 'Bài 18. Cấu tạo và liên kết trong tinh thể kim loại', summary: 'Mạng tinh thể và liên kết kim loại.', estimatedMinutes: 15 },
              { slug: 'bai-19-tinh-chat-kim-loai', title: 'Bài 19. Tính chất vật lí và hóa học của kim loại', summary: 'Tính khử chung và dãy điện hóa.', estimatedMinutes: 18 },
              { slug: 'bai-20-tach-kim-loai', title: 'Bài 20. Kim loại trong tự nhiên và phương pháp tách kim loại', summary: 'Nhiệt luyện, thủy luyện và điện phân.', estimatedMinutes: 18 },
              { slug: 'bai-21-hop-kim', title: 'Bài 21. Hợp kim', summary: 'Cấu tạo và tính chất ưu việt của gang, thép, duralumin.', estimatedMinutes: 12 },
              { slug: 'bai-22-an-mon-kim-loai', title: 'Bài 22. Sự ăn mòn kim loại', summary: 'Ăn mòn hóa học, ăn mòn điện hóa và biện pháp bảo vệ.', estimatedMinutes: 18 },
              { slug: 'bai-23-on-tap-chuong-6', title: 'Bài 23. Ôn tập chương 6', summary: 'Hệ thống hóa đại cương kim loại.', estimatedMinutes: 15 },
            ],
          },
          {
            title: 'Chương 7: Nguyên tố nhóm IA và nhóm IIA',
            description: 'Kim loại kiềm, kiềm thổ và độ cứng của nước.',
            lessons: [
              { slug: 'bai-24-nhom-ia', title: 'Bài 24. Nguyên tố nhóm IA', summary: 'Tính chất kim loại kiềm và quy trình Solvay.', estimatedMinutes: 18 },
              { slug: 'bai-25-nhom-iia', title: 'Bài 25. Nguyên tố nhóm IIA', summary: 'Hợp chất calcium và phương pháp làm mềm nước cứng.', estimatedMinutes: 18 },
              { slug: 'bai-26-on-tap-chuong-7', title: 'Bài 26. Ôn tập chương 7', summary: 'Tổng kết hóa học nhóm IA – IIA.', estimatedMinutes: 15 },
            ],
          },
          {
            title: 'Chương 8: Kim loại chuyển tiếp thứ nhất và phức chất',
            description: 'Cấu hình electron phân lớp 3d và cấu trúc hình học phức chất.',
            lessons: [
              { slug: 'bai-27-kim-loai-chuyen-tiep', title: 'Bài 27. Đại cương về kim loại chuyển tiếp dãy thứ nhất', summary: 'Số oxi hóa nhiều trạng thái và màu sắc ion chuyển tiếp.', estimatedMinutes: 18 },
              { slug: 'bai-28-so-luoc-phuc-chat', title: 'Bài 28. Sơ lược về phức chất', summary: 'Nguyên tử trung tâm, phối tử và số phối trí.', estimatedMinutes: 18 },
              { slug: 'bai-29-tinh-chat-ung-dung-phuc-chat', title: 'Bài 29. Tính chất và ứng dụng của phức chất', summary: 'Phản ứng thế phối tử và phức chất sinh học.', estimatedMinutes: 18 },
              { slug: 'bai-30-on-tap-chuong-8', title: 'Bài 30. Ôn tập chương 8', summary: 'Tổng ôn kim loại chuyển tiếp và phức chất.', estimatedMinutes: 15 },
            ],
          },
        ],
      },
      {
        slug: 'chuyen-de-hoa-hoc-chuyen-sau',
        title: 'Chuyên đề Hóa học Chuyên sâu & Bồi dưỡng HSG',
        description:
          'Khóa học mẫu cấp độ chuyên sâu về nhiệt động lực học hóa học, lai hóa orbital và cơ chế phản ứng hữu cơ.',
        difficulty: 'SPECIALIZED',
        gradeTag: 'Chuyên Hóa',
        units: [
          {
            title: 'Chuyên đề 1: Liên kết hóa học & Lai hóa Orbital',
            description: 'Mô hình VSEPR, lai hóa sp, sp2, sp3 và thuyết Orbital phân tử (MO).',
            lessons: [
              { slug: 'mo-hinh-vsepr-va-hinh-hoc-phan-tu', title: 'Mô hình VSEPR và dự đoán hình học phân tử', summary: 'Xác định góc liên kết và phân cực phân tử.', estimatedMinutes: 25 },
              { slug: 'thuyet-mo-va-bac-lien-ket', title: 'Thuyết Orbital phân tử (MO) và bậc liên kết', summary: 'Giản đồ năng lượng MO của phân tử hai nguyên tử chu kì 2.', estimatedMinutes: 25 },
            ],
          },
          {
            title: 'Chuyên đề 2: Nhiệt động lực học & Cân bằng nâng cao',
            description: 'Entropy, năng lượng tự do Gibbs và hằng số cân bằng phụ thuộc nhiệt độ.',
            lessons: [
              { slug: 'nang-luong-tu-do-gibbs', title: 'Năng lượng tự do Gibbs và chiều tự diễn biến', summary: 'Liên hệ giữa ΔG°, ΔH°, ΔS° và hằng số cân bằng K.', estimatedMinutes: 25 },
            ],
          },
        ],
      },
    ],
  },
  {
    slug: 'toan-hoc',
    name: 'Toán học',
    code: 'MATH',
    description:
      'Tư duy đại số, giải tích hàm số, hình học không gian và tổ hợp xác suất từ nền tảng THPT đến chuyên toán.',
    accentColor: '#4F46E5',
    iconKey: 'sigma',
    courses: [
      {
        slug: 'toan-thpt-nen-tang',
        title: 'Toán THPT Nền tảng: Hàm số & Lượng giác',
        description: 'Nội dung mẫu minh họa cho học sinh THPT về mệnh đề, hàm số bậc hai và lượng giác cơ bản.',
        difficulty: 'HIGH_SCHOOL',
        gradeTag: 'Lớp 10–11',
        units: [
          {
            title: 'Chương 1: Hàm số và Đồ thị',
            description: 'Khảo sát sự biến thiên và đồ thị các hàm số cơ bản.',
            lessons: [
              { slug: 'tap-xac-dinh-va-tinh-don-dieu', title: 'Tập xác định và tính đơn điệu của hàm số', summary: 'Phân tích miền xác định và khoảng đồng biến, nghịch biến.', estimatedMinutes: 15 },
              { slug: 'ham-so-bac-hai-parabol', title: 'Hàm số bậc hai và ứng dụng tối ưu', summary: 'Đỉnh parabol, trục đối xứng và bài toán cực trị thực tiễn.', estimatedMinutes: 18 },
            ],
          },
          {
            title: 'Chương 2: Phương trình Lượng giác',
            description: 'Đường tròn lượng giác và các công thức biến đổi.',
            lessons: [
              { slug: 'duong-tron-luong-giac', title: 'Đường tròn lượng giác và giá trị lượng giác', summary: 'Biểu diễn góc radian và mối liên hệ sin, cos, tan.', estimatedMinutes: 15 },
            ],
          },
        ],
      },
      {
        slug: 'giai-tich-nang-cao',
        title: 'Giải tích Nâng cao: Đạo hàm & Tích phân',
        description: 'Khóa học mẫu nâng cao phục vụ khảo sát hàm số, nguyên hàm và tích phân ứng dụng.',
        difficulty: 'ADVANCED',
        gradeTag: 'Lớp 12 Nâng cao',
        units: [
          {
            title: 'Chương 1: Ứng dụng Đạo hàm',
            description: 'Cực trị, tiệm cận và bài toán tương giao.',
            lessons: [
              { slug: 'cuc-tri-va-gia-tri-lon-nhat', title: 'Cực trị và giá trị lớn nhất – nhỏ nhất', summary: 'Ứng dụng đạo hàm cấp 1 và cấp 2 tìm điểm cực trị.', estimatedMinutes: 20 },
              { slug: 'tich-phan-xac-dinh', title: 'Tích phân xác định và diện tích hình phẳng', summary: 'Công thức Newton–Leibniz và ứng dụng hình học.', estimatedMinutes: 20 },
            ],
          },
        ],
      },
      {
        slug: 'toan-chuyen-to-hop',
        title: 'Chuyên đề Toán Chuyên: Tổ hợp & Bất đẳng thức',
        description: 'Khóa học mẫu chuyên sâu về nguyên lí Dirichlet, đếm nâng cao và bất đẳng thức cổ điển.',
        difficulty: 'SPECIALIZED',
        gradeTag: 'Chuyên Toán',
        units: [
          {
            title: 'Chuyên đề: Phương pháp Đếm & Bất đẳng thức',
            description: 'Song ánh, hàm sinh cơ bản và bất đẳng thức Cauchy–Schwarz.',
            lessons: [
              { slug: 'nguyen-li-dirichlet-va-song-anh', title: 'Nguyên lí Dirichlet và phương pháp song ánh', summary: 'Ứng dụng lập ánh xạ 1-1 giải bài toán tổ hợp.', estimatedMinutes: 25 },
            ],
          },
        ],
      },
    ],
  },
  {
    slug: 'vat-li',
    name: 'Vật lí',
    code: 'PHYS',
    description:
      'Cơ học cổ điển, dao động sóng, điện từ học và quang lượng tử với mô hình trực quan hóa hiện tượng.',
    accentColor: '#D97706',
    iconKey: 'orbit',
    courses: [
      {
        slug: 'vat-li-thpt-co-ban',
        title: 'Vật lí THPT: Động học & Động lực học',
        description: 'Nội dung mẫu minh họa về chuyển động thẳng, định luật Newton và bảo toàn cơ năng.',
        difficulty: 'HIGH_SCHOOL',
        gradeTag: 'Lớp 10–11',
        units: [
          {
            title: 'Chương 1: Các định luật Newton',
            description: 'Phân tích lực, gia tốc và hệ quy chiếu quán tính.',
            lessons: [
              { slug: 'ba-dinh-luat-newton', title: 'Ba định luật Newton về chuyển động', summary: 'Quán tính, định luật II F = ma và cặp lực trực đối.', estimatedMinutes: 16 },
              { slug: 'dinh-luat-bao-toan-co-nang', title: 'Công, công suất và bảo toàn cơ năng', summary: 'Chuyển hóa giữa động năng và thế năng trọng trường.', estimatedMinutes: 18 },
            ],
          },
        ],
      },
      {
        slug: 'dao-dong-song-dien-tu',
        title: 'Dao động, Sóng & Điện từ học Nâng cao',
        description: 'Khóa học mẫu nâng cao về dao động điều hòa, giao thoa sóng và mạch điện xoay chiều.',
        difficulty: 'ADVANCED',
        gradeTag: 'Lớp 11–12 Nâng cao',
        units: [
          {
            title: 'Chương 1: Dao động điều hòa & Sóng cơ',
            description: 'Phương trình li độ, vận tốc, gia tốc và giao thoa sóng.',
            lessons: [
              { slug: 'phuong-trinh-dao-dong-dieu-hoa', title: 'Phương trình dao động điều hòa và vòng tròn pha', summary: 'Mối liên hệ giữa dao động điều hòa và chuyển động tròn đều.', estimatedMinutes: 20 },
              { slug: 'giao-thoa-song-co', title: 'Giao thoa sóng cơ và điều kiện cực đại', summary: 'Phân tích vân giao thoa từ hai nguồn kết hợp.', estimatedMinutes: 20 },
            ],
          },
        ],
      },
      {
        slug: 'vat-li-chuyen-quang-luong-tu',
        title: 'Chuyên đề Vật lí Chuyên: Vật lí Lượng tử & Hạt nhân',
        description: 'Khóa học mẫu chuyên sâu về thuyết lượng tử ánh sáng, mẫu Bohr và phản ứng hạt nhân.',
        difficulty: 'SPECIALIZED',
        gradeTag: 'Chuyên Lí',
        units: [
          {
            title: 'Chuyên đề: Lượng tử ánh sáng & Mẫu nguyên tử Bohr',
            description: 'Hiệu ứng quang điện và phổ vạch nguyên tử hydrogen.',
            lessons: [
              { slug: 'hieu-ung-quang-dien-va-photon', title: 'Hiệu ứng quang điện và phương trình Einstein', summary: 'Năng lượng photon, công thoát và động năng ban đầu cực đại.', estimatedMinutes: 25 },
            ],
          },
        ],
      },
    ],
  },
  {
    slug: 'sinh-hoc',
    name: 'Sinh học',
    code: 'BIO',
    description:
      'Sinh học tế bào, sinh lí học cơ thể, cơ chế di truyền phân tử và hệ sinh thái tiến hóa.',
    accentColor: '#059669',
    iconKey: 'dna',
    courses: [
      {
        slug: 'sinh-hoc-te-bao-va-co-the',
        title: 'Sinh học THPT: Tế bào & Chuyển hóa năng lượng',
        description: 'Nội dung mẫu minh họa về cấu trúc tế bào nhân thực, màng sinh chất và quang hợp – hô hấp.',
        difficulty: 'HIGH_SCHOOL',
        gradeTag: 'Lớp 10–11',
        units: [
          {
            title: 'Chương 1: Cấu trúc Tế bào',
            description: 'So sánh tế bào nhân sơ, nhân thực và vận chuyển các chất qua màng.',
            lessons: [
              { slug: 'cau-truc-te-bao-nhan-thuc', title: 'Cấu trúc tế bào nhân thực và các bào quan', summary: 'Vai trò của nhân, ti thể, lục lạp và lưới nội chất.', estimatedMinutes: 16 },
              { slug: 'van-chuyen-qua-mang-sinh-chat', title: 'Vận chuyển chủ động và thụ động qua màng', summary: 'Thẩm thấu, khuếch tán và bơm ion Na+/K+.', estimatedMinutes: 15 },
            ],
          },
        ],
      },
      {
        slug: 'di-truyen-hoc-va-tien-hoa',
        title: 'Di truyền học & Tiến hóa Nâng cao',
        description: 'Khóa học mẫu nâng cao về cơ chế nhân đôi DNA, phiên mã, dịch mã và quy luật Mendel.',
        difficulty: 'ADVANCED',
        gradeTag: 'Lớp 12 Nâng cao',
        units: [
          {
            title: 'Chương 1: Cơ chế Di truyền ở cấp độ Phân tử',
            description: 'Từ DNA đến RNA và tổng hợp chuỗi polypeptide.',
            lessons: [
              { slug: 'nhan-doi-dna-va-phien-ma', title: 'Cơ chế nhân đôi DNA và phiên mã', summary: 'Vai trò của enzyme DNA polymerase và RNA polymerase.', estimatedMinutes: 20 },
              { slug: 'ma-di-truyen-va-dich-ma', title: 'Mã di truyền và quá trình dịch mã ở ribosome', summary: 'Bộ ba mở đầu, bộ ba kết thúc và polysome.', estimatedMinutes: 20 },
            ],
          },
        ],
      },
      {
        slug: 'sinh-hoc-phan-tu-chuyen-sau',
        title: 'Chuyên đề Sinh học Phân tử & Công nghệ Gene',
        description: 'Khóa học mẫu chuyên sâu về điều hòa biểu hiện gene Operon Lac và kĩ thuật PCR.',
        difficulty: 'SPECIALIZED',
        gradeTag: 'Chuyên Sinh',
        units: [
          {
            title: 'Chuyên đề: Điều hòa biểu hiện gene & PCR',
            description: 'Mô hình Operon Lac và khuếch đại DNA.',
            lessons: [
              { slug: 'mo-hinh-operon-lac-va-pcr', title: 'Cơ chế điều hòa Operon Lac và phản ứng PCR', summary: 'Tương tác protein ức chế với vùng vận hành O và chu kì nhiệt PCR.', estimatedMinutes: 25 },
            ],
          },
        ],
      },
    ],
  },
];

export function seedCurriculumIfEmpty(db: EduQuestDatabase): void {
  const existing = db.prepare('SELECT COUNT(*) AS count FROM subjects').get() as { count: number };
  if (existing.count > 0) {
    return;
  }

  const now = new Date().toISOString();
  const insertSubject = db.prepare(`
    INSERT INTO subjects (id, slug, name, code, description, accent_color, icon_key, sort_order, is_published, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
  `);
  const insertCourse = db.prepare(`
    INSERT INTO courses (id, subject_id, slug, title, description, difficulty, grade_tag, sort_order, is_published, is_demo_content, metadata_json, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?, ?, ?)
  `);
  const insertUnit = db.prepare(`
    INSERT INTO units (id, course_id, title, description, sort_order, is_published, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, 1, ?, ?)
  `);
  const insertLesson = db.prepare(`
    INSERT INTO lessons (id, unit_id, slug, title, summary, lesson_type, estimated_minutes, sort_order, is_published, extensible_config_json, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, 'CONCEPT', ?, ?, 1, ?, ?, ?)
  `);

  db.exec('BEGIN');
  try {
    SEED_CURRICULUM.forEach((subject, subjectIndex) => {
      const subjectId = crypto.randomUUID();
      insertSubject.run(
        subjectId,
        subject.slug,
        subject.name,
        subject.code,
        subject.description,
        subject.accentColor,
        subject.iconKey,
        subjectIndex + 1,
        now,
        now,
      );

      subject.courses.forEach((course, courseIndex) => {
        const courseId = crypto.randomUUID();
        insertCourse.run(
          courseId,
          subjectId,
          course.slug,
          course.title,
          course.description,
          course.difficulty,
          course.gradeTag,
          courseIndex + 1,
          JSON.stringify({ source: subject.slug === 'hoa-hoc' ? 'SGK_KNTT_DEMO' : 'SAMPLE_DEMO' }),
          now,
          now,
        );

        course.units.forEach((unit, unitIndex) => {
          const unitId = crypto.randomUUID();
          insertUnit.run(
            unitId,
            courseId,
            unit.title,
            unit.description,
            unitIndex + 1,
            now,
            now,
          );

          unit.lessons.forEach((lesson, lessonIndex) => {
            const lessonId = crypto.randomUUID();
            insertLesson.run(
              lessonId,
              unitId,
              lesson.slug,
              lesson.title,
              lesson.summary,
              lesson.estimatedMinutes,
              lessonIndex + 1,
              JSON.stringify({ futureQuestionBankReady: true, xpHooksReserved: true }),
              now,
              now,
            );
          });
        });
      });
    });

    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
