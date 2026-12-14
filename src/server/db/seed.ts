import crypto from 'node:crypto';
import type { ActivityOutlineItem, CourseDifficulty } from '../../shared/types.ts';
import type { EduQuestDatabase } from './database.ts';
import { seedP3QuestionBankAndActivities } from './seedP3.ts';
import { seedP4Gamification } from './seedP4.ts';

interface SeedLesson {
  slug: string;
  title: string;
  summary: string;
  estimatedMinutes: number;
  lessonType?: 'CONCEPT' | 'OPTIONAL' | 'REVIEW' | 'ADVANCED';
  isOptional?: boolean;
  isReview?: boolean;
  objectives?: string[];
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
  tags?: string[];
  objectives?: string[];
  prerequisiteCourseSlugs?: string[];
  units: SeedUnit[];
}

interface SeedSubject {
  slug: string;
  name: string;
  code: string;
  description: string;
  accentColor: string;
  iconKey: string;
  coverImageUrl: string;
  themeConfig: {
    accentHex: string;
    surfaceTint: string;
    borderAccent: string;
    textAccent: string;
  };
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
    coverImageUrl: '/src/assets/images/subject_chemistry_1797173368805.jpg',
    themeConfig: {
      accentHex: '#0891B2',
      surfaceTint: 'bg-cyan-50 dark:bg-cyan-950/40',
      borderAccent: 'border-cyan-200 dark:border-cyan-800/60',
      textAccent: 'text-cyan-700 dark:text-cyan-300',
    },
    courses: [
      {
        slug: 'hoa-hoc-10-kntt',
        title: 'Hóa học 10 — Kết nối tri thức với cuộc sống',
        description:
          'Nội dung mẫu minh họa bám sát mục lục SGK Hóa học 10 KNTT: cấu tạo nguyên tử, bảng tuần hoàn, liên kết hóa học, oxi hóa – khử, năng lượng và tốc độ phản ứng.',
        difficulty: 'HIGH_SCHOOL',
        gradeTag: 'Lớp 10 · SGK KNTT',
        tags: ['SGK KNTT', 'Hóa học 10', 'Nền tảng THPT'],
        objectives: [
          'Mô tả được cấu tạo nguyên tử, orbital nguyên tử và quy luật viết cấu hình electron.',
          'Giải thích xu hướng biến đổi tính chất nguyên tố và hợp chất theo bảng tuần hoàn.',
          'Phân biệt các loại liên kết hóa học, cân bằng phản ứng oxi hóa – khử và tính biến thiên enthalpy.',
        ],
        units: [
          {
            title: 'Chương 1: Cấu tạo nguyên tử',
            description: 'Khám phá hạt nhân, nguyên tố hóa học và cấu hình electron lớp vỏ nguyên tử.',
            lessons: [
              { slug: 'bai-1-thanh-phan-cua-nguyen-tu', title: 'Bài 1. Thành phần của nguyên tử', summary: 'Tìm hiểu electron, proton, neutron và kích thước, khối lượng nguyên tử.', estimatedMinutes: 15 },
              { slug: 'bai-2-nguyen-to-hoa-hoc', title: 'Bài 2. Nguyên tố hóa học', summary: 'Số hiệu nguyên tử, số khối, đồng vị và nguyên tử khối trung bình.', estimatedMinutes: 15 },
              { slug: 'bai-3-cau-truc-lop-vo-electron', title: 'Bài 3. Cấu trúc lớp vỏ electron nguyên tử', summary: 'Orbital nguyên tử (AO), lớp và phân lớp electron, nguyên lí vững bền và quy tắc Hund.', estimatedMinutes: 20, lessonType: 'ADVANCED' },
              { slug: 'bai-4-on-tap-chuong-1', title: 'Bài 4. Ôn tập chương 1', summary: 'Hệ thống hóa kiến thức cấu tạo nguyên tử và bài tập vận dụng.', estimatedMinutes: 15, lessonType: 'REVIEW', isReview: true },
            ],
          },
          {
            title: 'Chương 2: Bảng tuần hoàn các nguyên tố hóa học',
            description: 'Quy luật biến đổi cấu hình electron, bán kính, độ âm điện và tính chất hợp chất.',
            lessons: [
              { slug: 'bai-5-cau-tao-bang-tuan-hoan', title: 'Bài 5. Cấu tạo của bảng tuần hoàn các nguyên tố hóa học', summary: 'Nguyên tắc sắp xếp ô, chu kì, nhóm nguyên tố s, p, d, f.', estimatedMinutes: 15 },
              { slug: 'bai-6-xu-huong-bien-doi-tinh-chat-nguyen-tu', title: 'Bài 6. Xu hướng biến đổi tính chất nguyên tử', summary: 'Bán kính nguyên tử, độ âm điện, tính kim loại và tính phi kim.', estimatedMinutes: 18 },
              { slug: 'bai-7-xu-huong-bien-doi-hop-chat', title: 'Bài 7. Xu hướng biến đổi thành phần và tính chất hợp chất', summary: 'Oxide cao nhất, hydroxide và tính acid – base trong một chu kì.', estimatedMinutes: 15, lessonType: 'OPTIONAL', isOptional: true },
              { slug: 'bai-8-dinh-luat-tuan-hoan', title: 'Bài 8. Định luật tuần hoàn và ý nghĩa', summary: 'Mối liên hệ giữa vị trí trong bảng tuần hoàn và cấu tạo, tính chất nguyên tố.', estimatedMinutes: 15 },
              { slug: 'bai-9-on-tap-chuong-2', title: 'Bài 9. Ôn tập chương 2', summary: 'Tổng kết quy luật tuần hoàn và luyện tập định vị nguyên tố.', estimatedMinutes: 15, lessonType: 'REVIEW', isReview: true },
            ],
          },
          {
            title: 'Chương 3: Liên kết hóa học',
            description: 'Quy tắc octet, liên kết ion, cộng hóa trị, liên kết hydrogen và tương tác van der Waals.',
            lessons: [
              { slug: 'bai-10-quy-tac-octet', title: 'Bài 10. Quy tắc octet', summary: 'Xu hướng đạt cấu hình bền vững khí hiếm của các nguyên tử.', estimatedMinutes: 12 },
              { slug: 'bai-11-lien-ket-ion', title: 'Bài 11. Liên kết ion', summary: 'Sự tạo thành ion dương, ion âm và mạng tinh thể ion.', estimatedMinutes: 15 },
              { slug: 'bai-12-lien-ket-cong-hoa-tri', title: 'Bài 12. Liên kết cộng hóa trị', summary: 'Cặp electron dùng chung, công thức Lewis và liên kết sigma, pi.', estimatedMinutes: 20 },
              { slug: 'bai-13-lien-ket-hydrogen-van-der-waals', title: 'Bài 13. Liên kết hydrogen và tương tác van der Waals', summary: 'Ảnh hưởng của liên kết liên phân tử đến nhiệt độ sôi và độ tan.', estimatedMinutes: 15, lessonType: 'OPTIONAL', isOptional: true },
              { slug: 'bai-14-on-tap-chuong-3', title: 'Bài 14. Ôn tập chương 3', summary: 'So sánh bản chất các loại liên kết hóa học.', estimatedMinutes: 15, lessonType: 'REVIEW', isReview: true },
            ],
          },
          {
            title: 'Chương 4: Phản ứng oxi hóa – khử',
            description: 'Số oxi hóa, chất khử, chất oxi hóa và cân bằng phương trình theo thăng bằng electron.',
            lessons: [
              { slug: 'bai-15-phan-ung-oxi-hoa-khu', title: 'Bài 15. Phản ứng oxi hóa – khử', summary: 'Xác định số oxi hóa và lập phương trình phản ứng theo phương pháp thăng bằng electron.', estimatedMinutes: 20 },
              { slug: 'bai-16-on-tap-chuong-4', title: 'Bài 16. Ôn tập chương 4', summary: 'Thực hành cân bằng phản ứng oxi hóa – khử trong thực tiễn.', estimatedMinutes: 15, lessonType: 'REVIEW', isReview: true },
            ],
          },
          {
            title: 'Chương 5: Năng lượng hóa học',
            description: 'Phản ứng tỏa nhiệt, thu nhiệt và biến thiên enthalpy chuẩn.',
            lessons: [
              { slug: 'bai-17-bien-thien-enthalpy', title: 'Bài 17. Biến thiên enthalpy trong các phản ứng hóa học', summary: 'Tính biến thiên enthalpy chuẩn từ nhiệt tạo thành và năng lượng liên kết.', estimatedMinutes: 20 },
              { slug: 'bai-18-on-tap-chuong-5', title: 'Bài 18. Ôn tập chương 5', summary: 'Ứng dụng nhiệt hóa học trong nhiên liệu và đời sống.', estimatedMinutes: 15, lessonType: 'REVIEW', isReview: true },
            ],
          },
          {
            title: 'Chương 6: Tốc độ phản ứng',
            description: 'Tốc độ trung bình, định luật tác dụng khối lượng và các yếu tố ảnh hưởng.',
            lessons: [
              { slug: 'bai-19-toc-do-phan-ung', title: 'Bài 19. Tốc độ phản ứng', summary: 'Ảnh hưởng của nồng độ, nhiệt độ, áp suất, diện tích bề mặt và chất xúc tác.', estimatedMinutes: 18 },
              { slug: 'bai-20-on-tap-chuong-6', title: 'Bài 20. Ôn tập chương 6', summary: 'Bài tập tính tốc độ và giải thích hiện tượng thực tế.', estimatedMinutes: 15, lessonType: 'REVIEW', isReview: true },
            ],
          },
          {
            title: 'Chương 7: Nguyên tố nhóm halogen',
            description: 'Tính chất đơn chất halogen, hydrogen halide và muối halide.',
            lessons: [
              { slug: 'bai-21-nhom-halogen', title: 'Bài 21. Nhóm halogen', summary: 'Xu hướng biến đổi tính chất vật lí và tính oxi hóa từ F2 đến I2.', estimatedMinutes: 18 },
              { slug: 'bai-22-hydrogen-halide-muoi-halide', title: 'Bài 22. Hydrogen halide và muối halide', summary: 'Tính acid của dãy HX, tính khử và nhận biết ion halide.', estimatedMinutes: 18 },
              { slug: 'bai-23-on-tap-chuong-7', title: 'Bài 23. Ôn tập chương 7', summary: 'Hệ thống hóa hóa học halogen.', estimatedMinutes: 15, lessonType: 'REVIEW', isReview: true },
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
        tags: ['SGK KNTT', 'Hóa học 11', 'Hữu cơ nhập môn'],
        prerequisiteCourseSlugs: ['hoa-hoc-10-kntt'],
        objectives: [
          'Vận dụng hằng số cân bằng Kc và nguyên lí Le Chatelier giải thích chuyển dịch cân bằng.',
          'Nắm vững tính chất đơn chất, hợp chất của Nitrogen và Sulfur trong công nghiệp.',
          'Đọc hiểu phổ IR/MS cơ bản và hệ thống hóa phản ứng các hợp chất hữu cơ lớp 11.',
        ],
        units: [
          {
            title: 'Chương 1: Cân bằng hóa học',
            description: 'Phản ứng thuận nghịch, hằng số cân bằng Kc, nguyên lí Le Chatelier và pH dung dịch.',
            lessons: [
              { slug: 'bai-1-khai-niem-can-bang-hoa-hoc', title: 'Bài 1. Khái niệm về cân bằng hóa học', summary: 'Trạng thái cân bằng, hằng số Kc và sự chuyển dịch cân bằng.', estimatedMinutes: 18 },
              { slug: 'bai-2-can-bang-trong-dung-dich-nuoc', title: 'Bài 2. Cân bằng trong dung dịch nước', summary: 'Sự điện li, thuyết Bronsted–Lowry, pH và chuẩn độ acid – base.', estimatedMinutes: 20 },
              { slug: 'bai-3-on-tap-chuong-1', title: 'Bài 3. Ôn tập chương 1', summary: 'Giải bài tập cân bằng và chuẩn độ dung dịch.', estimatedMinutes: 15, lessonType: 'REVIEW', isReview: true },
            ],
          },
          {
            title: 'Chương 2: Nitrogen – Sulfur',
            description: 'Đơn chất N2, NH3, muối ammonium, acid nitric, sulfur và sulfuric acid.',
            lessons: [
              { slug: 'bai-4-nitrogen', title: 'Bài 4. Nitrogen', summary: 'Liên kết ba bền vững và tính chất hóa học của khí nitrogen.', estimatedMinutes: 15 },
              { slug: 'bai-5-ammonia-muoi-ammonium', title: 'Bài 5. Ammonia và muối ammonium', summary: 'Cấu tạo phân tử NH3, quy trình Haber và ứng dụng phân đạm.', estimatedMinutes: 18 },
              { slug: 'bai-6-hop-chat-nitrogen-oxygen', title: 'Bài 6. Một số hợp chất của nitrogen với oxygen', summary: 'Oxide của nitrogen, hiện tượng mưa acid và tính chất HNO3.', estimatedMinutes: 18, lessonType: 'OPTIONAL', isOptional: true },
              { slug: 'bai-7-sulfur-sulfur-dioxide', title: 'Bài 7. Sulfur và sulfur dioxide', summary: 'Tính chất oxi hóa – khử của S và SO2 trong công nghiệp và môi trường.', estimatedMinutes: 15 },
              { slug: 'bai-8-sulfuric-acid-muoi-sulfate', title: 'Bài 8. Sulfuric acid và muối sulfate', summary: 'Tính háo nước, tính oxi hóa mạnh của H2SO4 đặc và nhận biết ion sulfate.', estimatedMinutes: 18 },
              { slug: 'bai-9-on-tap-chuong-2', title: 'Bài 9. Ôn tập chương 2', summary: 'Tổng kết chuỗi chuyển hóa Nitrogen và Sulfur.', estimatedMinutes: 15, lessonType: 'REVIEW', isReview: true },
            ],
          },
          {
            title: 'Chương 3: Đại cương về hóa học hữu cơ',
            description: 'Tách biệt tinh chế, phổ hồng ngoại IR, phổ khối MS và cấu tạo phân tử hữu cơ.',
            lessons: [
              { slug: 'bai-10-hop-chat-huu-co', title: 'Bài 10. Hợp chất hữu cơ và hóa học hữu cơ', summary: 'Đặc điểm chung, phân loại nhóm chức và đọc phổ hồng ngoại IR.', estimatedMinutes: 18 },
              { slug: 'bai-11-phuong-phap-tach-biet-tinh-che', title: 'Bài 11. Phương pháp tách biệt và tinh chế hợp chất hữu cơ', summary: 'Chiết, chưng cất, kết tinh và sắc kí cột.', estimatedMinutes: 15, lessonType: 'OPTIONAL', isOptional: true },
              { slug: 'bai-12-cong-thuc-phan-tu', title: 'Bài 12. Công thức phân tử hợp chất hữu cơ', summary: 'Thiết lập công thức đơn giản nhất và sử dụng phổ khối lượng MS.', estimatedMinutes: 18 },
              { slug: 'bai-13-cau-tao-hoa-hoc', title: 'Bài 13. Cấu tạo hóa học hợp chất hữu cơ', summary: 'Thuyết cấu tạo hóa học và các loại đồng phân cấu tạo.', estimatedMinutes: 18 },
              { slug: 'bai-14-on-tap-chuong-3', title: 'Bài 14. Ôn tập chương 3', summary: 'Bài tập tổng hợp xác định công thức cấu tạo từ phổ IR và MS.', estimatedMinutes: 15, lessonType: 'REVIEW', isReview: true },
            ],
          },
          {
            title: 'Chương 4: Hydrocarbon',
            description: 'Alkane, Alkene, Alkyne và Arene (Hydrocarbon thơm).',
            lessons: [
              { slug: 'bai-15-alkane', title: 'Bài 15. Alkane', summary: 'Danh pháp IUPAC, phản ứng thế gốc tự do và cracking.', estimatedMinutes: 18 },
              { slug: 'bai-16-hydrocarbon-khong-no', title: 'Bài 16. Hydrocarbon không no', summary: 'Đồng phân hình học cis–trans, quy tắc Markovnikov và phản ứng trùng hợp.', estimatedMinutes: 20 },
              { slug: 'bai-17-arene', title: 'Bài 17. Arene (Hydrocarbon thơm)', summary: 'Cấu trúc vòng benzene và phản ứng thế ái điện tử.', estimatedMinutes: 18, lessonType: 'ADVANCED' },
              { slug: 'bai-18-on-tap-chuong-4', title: 'Bài 18. Ôn tập chương 4', summary: 'Hệ thống hóa phản ứng và chuyển hóa giữa các hydrocarbon.', estimatedMinutes: 15, lessonType: 'REVIEW', isReview: true },
            ],
          },
          {
            title: 'Chương 5: Dẫn xuất halogen – Alcohol – Phenol',
            description: 'Tính chất hóa học đặc trưng của nhóm –X và nhóm –OH.',
            lessons: [
              { slug: 'bai-19-dan-xuat-halogen', title: 'Bài 19. Dẫn xuất halogen', summary: 'Phản ứng thủy phân và phản ứng tách HX theo quy tắc Zaitsev.', estimatedMinutes: 15 },
              { slug: 'bai-20-alcohol', title: 'Bài 20. Alcohol', summary: 'Bậc alcohol, liên kết hydrogen, phản ứng oxi hóa và tách nước.', estimatedMinutes: 18 },
              { slug: 'bai-21-phenol', title: 'Bài 21. Phenol', summary: 'Ảnh hưởng qua lại giữa vòng benzene và nhóm –OH.', estimatedMinutes: 15 },
              { slug: 'bai-22-on-tap-chuong-5', title: 'Bài 22. Ôn tập chương 5', summary: 'Phân biệt và tổng hợp dẫn xuất halogen, alcohol, phenol.', estimatedMinutes: 15, lessonType: 'REVIEW', isReview: true },
            ],
          },
          {
            title: 'Chương 6: Hợp chất carbonyl – Carboxylic acid',
            description: 'Aldehyde, Ketone và Carboxylic acid.',
            lessons: [
              { slug: 'bai-23-hop-chat-carbonyl', title: 'Bài 23. Hợp chất carbonyl', summary: 'Phản ứng tráng bạc Tollens, Cu(OH)2 và phản ứng tạo iodoform.', estimatedMinutes: 18 },
              { slug: 'bai-24-carboxylic-acid', title: 'Bài 24. Carboxylic acid', summary: 'Tính acid yếu và phản ứng ester hóa thuận nghịch.', estimatedMinutes: 18 },
              { slug: 'bai-25-on-tap-chuong-6', title: 'Bài 25. Ôn tập chương 6', summary: 'Hệ thống hóa hóa hữu cơ lớp 11.', estimatedMinutes: 15, lessonType: 'REVIEW', isReview: true },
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
        tags: ['SGK KNTT', 'Hóa học 12', 'Ôn thi THPT'],
        prerequisiteCourseSlugs: ['hoa-hoc-11-kntt'],
        objectives: [
          'Phân tích cấu trúc, phản ứng thủy phân của Ester, Lipid, Carbohydrate, Amino acid và Polymer.',
          'Tính toán sức điện động chuẩn của pin Galvani và sản phẩm điện phân dung dịch/nóng chảy.',
          'Giải thích tính chất kim loại nhóm IA, IIA, dãy chuyển tiếp thứ nhất và cơ sở phức chất.',
        ],
        units: [
          {
            title: 'Chương 1: Ester – Lipid',
            description: 'Cấu tạo, phản ứng thủy phân ester và công nghiệp xà phòng.',
            lessons: [
              { slug: 'bai-1-ester-lipid', title: 'Bài 1. Ester – Lipid', summary: 'Danh pháp, phản ứng xà phòng hóa và chất béo.', estimatedMinutes: 18 },
              { slug: 'bai-2-xa-phong-chat-giat-rua', title: 'Bài 2. Xà phòng và chất giặt rửa', summary: 'Cơ chế làm sạch và phân biệt xà phòng với chất giặt rửa tổng hợp.', estimatedMinutes: 15, lessonType: 'OPTIONAL', isOptional: true },
              { slug: 'bai-3-on-tap-chuong-1', title: 'Bài 3. Ôn tập chương 1', summary: 'Luyện tập bài toán thủy phân ester và chất béo.', estimatedMinutes: 15, lessonType: 'REVIEW', isReview: true },
            ],
          },
          {
            title: 'Chương 2: Carbohydrate',
            description: 'Monosaccharide, Disaccharide và Polysaccharide.',
            lessons: [
              { slug: 'bai-4-glucose-fructose', title: 'Bài 4. Giới thiệu carbohydrate. Glucose và fructose', summary: 'Cấu trúc mạch vòng, tính chất polyalcohol và phản ứng oxi hóa.', estimatedMinutes: 18 },
              { slug: 'bai-5-saccharose-maltose', title: 'Bài 5. Saccharose và maltose', summary: 'Phản ứng thủy phân và tính chất riêng biệt của disaccharide.', estimatedMinutes: 15 },
              { slug: 'bai-6-tinh-bot-cellulose', title: 'Bài 6. Tinh bột và cellulose', summary: 'Cấu trúc mạch phân nhánh, mạch thẳng và ứng dụng vật liệu sinh học.', estimatedMinutes: 18 },
              { slug: 'bai-7-on-tap-chuong-2', title: 'Bài 7. Ôn tập chương 2', summary: 'Hệ thống hóa chuyển hóa carbohydrate.', estimatedMinutes: 15, lessonType: 'REVIEW', isReview: true },
            ],
          },
          {
            title: 'Chương 3: Hợp chất chứa nitrogen',
            description: 'Amine, Amino acid, Peptide, Protein và Enzyme.',
            lessons: [
              { slug: 'bai-8-amine', title: 'Bài 8. Amine', summary: 'Tính base của amine và phản ứng với nitrous acid, bromine.', estimatedMinutes: 18 },
              { slug: 'bai-9-amino-acid-peptide', title: 'Bài 9. Amino acid và peptide', summary: 'Tính lưỡng tính, điểm đẳng điện và phản ứng màu biuret.', estimatedMinutes: 20 },
              { slug: 'bai-10-protein-enzyme', title: 'Bài 10. Protein và enzyme', summary: 'Cấu trúc bậc của protein, sự đông tụ và vai trò xúc tác sinh học.', estimatedMinutes: 15, lessonType: 'OPTIONAL', isOptional: true },
              { slug: 'bai-11-on-tap-chuong-3', title: 'Bài 11. Ôn tập chương 3', summary: 'Bài tập amino acid và chuỗi peptide.', estimatedMinutes: 15, lessonType: 'REVIEW', isReview: true },
            ],
          },
          {
            title: 'Chương 4: Polymer',
            description: 'Phản ứng trùng hợp, trùng ngưng và vật liệu polymer hiện đại.',
            lessons: [
              { slug: 'bai-12-dai-cuong-polymer', title: 'Bài 12. Đại cương về polymer', summary: 'Cấu trúc mạch polymer và phương pháp tổng hợp.', estimatedMinutes: 15 },
              { slug: 'bai-13-vat-lieu-polymer', title: 'Bài 13. Vật liệu polymer', summary: 'Chất dẻo, tơ, cao su và vật liệu composite.', estimatedMinutes: 15 },
              { slug: 'bai-14-on-tap-chuong-4', title: 'Bài 14. Ôn tập chương 4', summary: 'Tổng kết phân loại và tái chế polymer.', estimatedMinutes: 12, lessonType: 'REVIEW', isReview: true },
            ],
          },
          {
            title: 'Chương 5: Pin điện và điện phân',
            description: 'Thế điện cực chuẩn, pin Galvani và quy trình điện phân.',
            lessons: [
              { slug: 'bai-15-the-dien-cuc-nguon-dien', title: 'Bài 15. Thế điện cực và nguồn điện hóa học', summary: 'Cặp oxi hóa – khử, sức điện động chuẩn của pin Galvani.', estimatedMinutes: 20 },
              { slug: 'bai-16-dien-phan', title: 'Bài 16. Điện phân', summary: 'Thứ tự điện phân ở các điện cực và định luật Faraday.', estimatedMinutes: 20 },
              { slug: 'bai-17-on-tap-chuong-5', title: 'Bài 17. Ôn tập chương 5', summary: 'Luyện tập pin điện và bài toán điện phân.', estimatedMinutes: 15, lessonType: 'REVIEW', isReview: true },
            ],
          },
          {
            title: 'Chương 6: Đại cương về kim loại',
            description: 'Tinh thể kim loại, điều chế, hợp kim và ăn mòn kim loại.',
            lessons: [
              { slug: 'bai-18-tinh-the-kim-loai', title: 'Bài 18. Cấu tạo và liên kết trong tinh thể kim loại', summary: 'Mạng tinh thể và liên kết kim loại.', estimatedMinutes: 15 },
              { slug: 'bai-19-tinh-chat-kim-loai', title: 'Bài 19. Tính chất vật lí và hóa học của kim loại', summary: 'Tính khử chung và dãy điện hóa.', estimatedMinutes: 18 },
              { slug: 'bai-20-tach-kim-loai', title: 'Bài 20. Kim loại trong tự nhiên và phương pháp tách kim loại', summary: 'Nhiệt luyện, thủy luyện và điện phân.', estimatedMinutes: 18 },
              { slug: 'bai-21-hop-kim', title: 'Bài 21. Hợp kim', summary: 'Cấu tạo và tính chất ưu việt của gang, thép, duralumin.', estimatedMinutes: 12, lessonType: 'OPTIONAL', isOptional: true },
              { slug: 'bai-22-an-mon-kim-loai', title: 'Bài 22. Sự ăn mòn kim loại', summary: 'Ăn mòn hóa học, ăn mòn điện hóa và biện pháp bảo vệ.', estimatedMinutes: 18 },
              { slug: 'bai-23-on-tap-chuong-6', title: 'Bài 23. Ôn tập chương 6', summary: 'Hệ thống hóa đại cương kim loại.', estimatedMinutes: 15, lessonType: 'REVIEW', isReview: true },
            ],
          },
          {
            title: 'Chương 7: Nguyên tố nhóm IA và nhóm IIA',
            description: 'Kim loại kiềm, kiềm thổ và độ cứng của nước.',
            lessons: [
              { slug: 'bai-24-nhom-ia', title: 'Bài 24. Nguyên tố nhóm IA', summary: 'Tính chất kim loại kiềm và quy trình Solvay.', estimatedMinutes: 18 },
              { slug: 'bai-25-nhom-iia', title: 'Bài 25. Nguyên tố nhóm IIA', summary: 'Hợp chất calcium và phương pháp làm mềm nước cứng.', estimatedMinutes: 18 },
              { slug: 'bai-26-on-tap-chuong-7', title: 'Bài 26. Ôn tập chương 7', summary: 'Tổng kết hóa học nhóm IA – IIA.', estimatedMinutes: 15, lessonType: 'REVIEW', isReview: true },
            ],
          },
          {
            title: 'Chương 8: Kim loại chuyển tiếp thứ nhất và phức chất',
            description: 'Cấu hình electron phân lớp 3d và cấu trúc hình học phức chất.',
            lessons: [
              { slug: 'bai-27-kim-loai-chuyen-tiep', title: 'Bài 27. Đại cương về kim loại chuyển tiếp dãy thứ nhất', summary: 'Số oxi hóa nhiều trạng thái và màu sắc ion chuyển tiếp.', estimatedMinutes: 18 },
              { slug: 'bai-28-so-luoc-phuc-chat', title: 'Bài 28. Sơ lược về phức chất', summary: 'Nguyên tử trung tâm, phối tử và số phối trí.', estimatedMinutes: 18 },
              { slug: 'bai-29-tinh-chat-ung-dung-phuc-chat', title: 'Bài 29. Tính chất và ứng dụng của phức chất', summary: 'Phản ứng thế phối tử và phức chất sinh học.', estimatedMinutes: 18, lessonType: 'ADVANCED' },
              { slug: 'bai-30-on-tap-chuong-8', title: 'Bài 30. Ôn tập chương 8', summary: 'Tổng ôn kim loại chuyển tiếp và phức chất.', estimatedMinutes: 15, lessonType: 'REVIEW', isReview: true },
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
        tags: ['HSG Quốc gia', 'Hóa đại cương nâng cao', 'Cơ chế phản ứng'],
        prerequisiteCourseSlugs: ['hoa-hoc-12-kntt'],
        objectives: [
          'Dự đoán hình học phân tử bằng mô hình VSEPR và giải thích giản đồ MO.',
          'Tính biến thiên năng lượng tự do Gibbs ΔG° và đánh giá chiều phản ứng hóa học.',
        ],
        units: [
          {
            title: 'Chuyên đề 1: Liên kết hóa học & Lai hóa Orbital',
            description: 'Mô hình VSEPR, lai hóa sp, sp2, sp3 và thuyết Orbital phân tử (MO).',
            lessons: [
              { slug: 'mo-hinh-vsepr-va-hinh-hoc-phan-tu', title: 'Mô hình VSEPR và dự đoán hình học phân tử', summary: 'Xác định góc liên kết và phân cực phân tử.', estimatedMinutes: 25 },
              { slug: 'lai-hoa-orbital-va-lien-ket-pi', title: 'Lai hóa sp, sp2, sp3 và liên kết không định chỗ', summary: 'Phân tích cấu trúc cộng hưởng và độ bền phân tử.', estimatedMinutes: 20, lessonType: 'OPTIONAL', isOptional: true },
              { slug: 'thuyet-mo-va-bac-lien-ket', title: 'Thuyết Orbital phân tử (MO) và bậc liên kết', summary: 'Giản đồ năng lượng MO của phân tử hai nguyên tử chu kì 2.', estimatedMinutes: 25, lessonType: 'ADVANCED' },
            ],
          },
          {
            title: 'Chuyên đề 2: Nhiệt động lực học & Cân bằng nâng cao',
            description: 'Entropy, năng lượng tự do Gibbs và hằng số cân bằng phụ thuộc nhiệt độ.',
            lessons: [
              { slug: 'nang-luong-tu-do-gibbs', title: 'Năng lượng tự do Gibbs và chiều tự diễn biến', summary: 'Liên hệ giữa ΔG°, ΔH°, ΔS° và hằng số cân bằng K.', estimatedMinutes: 25 },
              { slug: 'on-tap-nhiet-dong-luc-hoc', title: 'Ôn tập tổng hợp Nhiệt động lực học', summary: 'Bài tập tính cân bằng và áp dụng phương trình Van’t Hoff.', estimatedMinutes: 20, lessonType: 'REVIEW', isReview: true },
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
    coverImageUrl: '/src/assets/images/subject_math_1797173368454.jpg',
    themeConfig: {
      accentHex: '#4F46E5',
      surfaceTint: 'bg-indigo-50 dark:bg-indigo-950/40',
      borderAccent: 'border-indigo-200 dark:border-indigo-800/60',
      textAccent: 'text-indigo-700 dark:text-indigo-300',
    },
    courses: [
      {
        slug: 'toan-thpt-nen-tang',
        title: 'Toán THPT Nền tảng: Hàm số & Lượng giác',
        description: 'Nội dung mẫu minh họa cho học sinh THPT về mệnh đề, hàm số bậc hai và lượng giác cơ bản.',
        difficulty: 'HIGH_SCHOOL',
        gradeTag: 'Lớp 10–11',
        tags: ['Toán THPT', 'Hàm số', 'Lượng giác'],
        objectives: [
          'Tìm tập xác định, xét tính chẵn lẻ và khoảng đồng biến – nghịch biến của hàm số.',
          'Vận dụng đường tròn lượng giác giải phương trình lượng giác cơ bản.',
        ],
        units: [
          {
            title: 'Chương 1: Hàm số và Đồ thị',
            description: 'Khảo sát sự biến thiên và đồ thị các hàm số cơ bản.',
            lessons: [
              { slug: 'tap-xac-dinh-va-tinh-don-dieu', title: 'Tập xác định và tính đơn điệu của hàm số', summary: 'Phân tích miền xác định và khoảng đồng biến, nghịch biến.', estimatedMinutes: 15 },
              { slug: 'ham-so-bac-hai-parabol', title: 'Hàm số bậc hai và ứng dụng tối ưu', summary: 'Đỉnh parabol, trục đối xứng và bài toán cực trị thực tiễn.', estimatedMinutes: 18 },
              { slug: 'bien-doi-do-thi-nang-cao', title: 'Phép tịnh tiến và đối xứng đồ thị hàm số', summary: 'Nhận dạng nhanh đồ thị hàm trị tuyệt đối.', estimatedMinutes: 15, lessonType: 'OPTIONAL', isOptional: true },
            ],
          },
          {
            title: 'Chương 2: Phương trình Lượng giác',
            description: 'Đường tròn lượng giác và các công thức biến đổi.',
            lessons: [
              { slug: 'duong-tron-luong-giac', title: 'Đường tròn lượng giác và giá trị lượng giác', summary: 'Biểu diễn góc radian và mối liên hệ sin, cos, tan.', estimatedMinutes: 15 },
              { slug: 'on-tap-ham-so-luong-giac', title: 'Ôn tập Hàm số & Lượng giác', summary: 'Hệ thống hóa công thức cộng, nhân đôi và bài tập tổng hợp.', estimatedMinutes: 18, lessonType: 'REVIEW', isReview: true },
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
        tags: ['Giải tích 12', 'Đạo hàm', 'Tích phân'],
        prerequisiteCourseSlugs: ['toan-thpt-nen-tang'],
        objectives: [
          'Sử dụng đạo hàm cấp 1 và cấp 2 tìm cực trị, tiệm cận và giá trị lớn nhất – nhỏ nhất.',
          'Tính tích phân xác định và ứng dụng tính diện tích, thể tích khối tròn xoay.',
        ],
        units: [
          {
            title: 'Chương 1: Ứng dụng Đạo hàm & Tích phân',
            description: 'Cực trị, tiệm cận, bài toán tương giao và tích phân ứng dụng.',
            lessons: [
              { slug: 'cuc-tri-va-gia-tri-lon-nhat', title: 'Cực trị và giá trị lớn nhất – nhỏ nhất', summary: 'Ứng dụng đạo hàm cấp 1 và cấp 2 tìm điểm cực trị.', estimatedMinutes: 20 },
              { slug: 'tich-phan-xac-dinh', title: 'Tích phân xác định và diện tích hình phẳng', summary: 'Công thức Newton–Leibniz và ứng dụng hình học.', estimatedMinutes: 20 },
              { slug: 'the-tich-khoi-tron-xoay', title: 'Thể tích khối tròn xoay và bài toán chuyển động', summary: 'Mở rộng ứng dụng tích phân vào bài toán vật lí.', estimatedMinutes: 20, lessonType: 'ADVANCED' },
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
        tags: ['Toán chuyên', 'Tổ hợp', 'Bất đẳng thức'],
        prerequisiteCourseSlugs: ['giai-tich-nang-cao'],
        objectives: [
          'Thiết lập song ánh đếm cấu hình tổ hợp và áp dụng nguyên lí Dirichlet.',
          'Chứng minh bất đẳng thức bằng AM-GM, Cauchy-Schwarz và kĩ thuật chọn điểm rơi.',
        ],
        units: [
          {
            title: 'Chuyên đề: Phương pháp Đếm & Bất đẳng thức',
            description: 'Song ánh, hàm sinh cơ bản và bất đẳng thức Cauchy–Schwarz.',
            lessons: [
              { slug: 'nguyen-li-dirichlet-va-song-anh', title: 'Nguyên lí Dirichlet và phương pháp song ánh', summary: 'Ứng dụng lập ánh xạ 1-1 giải bài toán tổ hợp.', estimatedMinutes: 25 },
              { slug: 'bat-dang-thuc-cauchy-schwarz', title: 'Kĩ thuật chọn điểm rơi với Cauchy–Schwarz', summary: 'Ước lượng cận đối xứng và chứng minh cực trị đại số.', estimatedMinutes: 25, lessonType: 'ADVANCED' },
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
    coverImageUrl: '/src/assets/images/subject_physics_1797173369139.jpg',
    themeConfig: {
      accentHex: '#D97706',
      surfaceTint: 'bg-amber-50 dark:bg-amber-950/40',
      borderAccent: 'border-amber-200 dark:border-amber-800/60',
      textAccent: 'text-amber-700 dark:text-amber-300',
    },
    courses: [
      {
        slug: 'vat-li-thpt-co-ban',
        title: 'Vật lí THPT: Động học & Động lực học',
        description: 'Nội dung mẫu minh họa về chuyển động thẳng, định luật Newton và bảo toàn cơ năng.',
        difficulty: 'HIGH_SCHOOL',
        gradeTag: 'Lớp 10–11',
        tags: ['Cơ học', 'Định luật Newton', 'Cơ năng'],
        objectives: [
          'Phân tích hợp lực và viết phương trình động lực học theo ba định luật Newton.',
          'Áp dụng định luật bảo toàn cơ năng giải bài toán chuyển động trong trọng trường.',
        ],
        units: [
          {
            title: 'Chương 1: Các định luật Newton & Bảo toàn cơ năng',
            description: 'Phân tích lực, gia tốc, hệ quy chiếu quán tính và bảo toàn năng lượng.',
            lessons: [
              { slug: 'ba-dinh-luat-newton', title: 'Ba định luật Newton về chuyển động', summary: 'Quán tính, định luật II F = ma và cặp lực trực đối.', estimatedMinutes: 16 },
              { slug: 'luc-ma-sat-va-mat-phang-nghieng', title: 'Phân tích lực trên mặt phẳng nghiêng', summary: 'Thực hành phân tích lực ma sát và phản lực pháp tuyến.', estimatedMinutes: 15, lessonType: 'OPTIONAL', isOptional: true },
              { slug: 'dinh-luat-bao-toan-co-nang', title: 'Công, công suất và bảo toàn cơ năng', summary: 'Chuyển hóa giữa động năng và thế năng trọng trường.', estimatedMinutes: 18 },
              { slug: 'on-tap-dong-luc-hoc', title: 'Ôn tập Động lực học & Cơ năng', summary: 'Hệ thống hóa phương pháp giải bài toán cơ học cổ điển.', estimatedMinutes: 15, lessonType: 'REVIEW', isReview: true },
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
        tags: ['Dao động', 'Sóng cơ', 'Điện từ'],
        prerequisiteCourseSlugs: ['vat-li-thpt-co-ban'],
        objectives: [
          'Dùng vòng tròn pha xác định trạng thái dao động điều hòa.',
          'Phân tích điều kiện cực đại, cực tiểu trong giao thoa sóng cơ.',
        ],
        units: [
          {
            title: 'Chương 1: Dao động điều hòa & Sóng cơ',
            description: 'Phương trình li độ, vận tốc, gia tốc và giao thoa sóng.',
            lessons: [
              { slug: 'phuong-trinh-dao-dong-dieu-hoa', title: 'Phương trình dao động điều hòa và vòng tròn pha', summary: 'Mối liên hệ giữa dao động điều hòa và chuyển động tròn đều.', estimatedMinutes: 20 },
              { slug: 'giao-thoa-song-co', title: 'Giao thoa sóng cơ và điều kiện cực đại', summary: 'Phân tích vân giao thoa từ hai nguồn kết hợp.', estimatedMinutes: 20 },
              { slug: 'song-dung-va-cong-huong', title: 'Sóng dừng trên dây và hiện tượng cộng hưởng', summary: 'Điều kiện hình thành nút sóng, bụng sóng và ứng dụng.', estimatedMinutes: 18, lessonType: 'ADVANCED' },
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
        tags: ['Quang lượng tử', 'Hạt nhân', 'Chuyên Lí'],
        prerequisiteCourseSlugs: ['dao-dong-song-dien-tu'],
        objectives: [
          'Vận dụng phương trình Einstein giải thích hiệu ứng quang điện ngoài.',
          'Tính năng lượng liên kết và cân bằng phản ứng hạt nhân.',
        ],
        units: [
          {
            title: 'Chuyên đề: Lượng tử ánh sáng & Mẫu nguyên tử Bohr',
            description: 'Hiệu ứng quang điện và phổ vạch nguyên tử hydrogen.',
            lessons: [
              { slug: 'hieu-ung-quang-dien-va-photon', title: 'Hiệu ứng quang điện và phương trình Einstein', summary: 'Năng lượng photon, công thoát và động năng ban đầu cực đại.', estimatedMinutes: 25 },
              { slug: 'mau-bohr-va-quang-pho-vach', title: 'Mẫu nguyên tử Bohr và dãy quang phổ Hydrogen', summary: 'Tiên đề dừng và bước sóng phát xạ khi chuyển mức năng lượng.', estimatedMinutes: 22, lessonType: 'ADVANCED' },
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
    coverImageUrl: '/src/assets/images/subject_biology_1797173368502.jpg',
    themeConfig: {
      accentHex: '#059669',
      surfaceTint: 'bg-emerald-50 dark:bg-emerald-950/40',
      borderAccent: 'border-emerald-200 dark:border-emerald-800/60',
      textAccent: 'text-emerald-700 dark:text-emerald-300',
    },
    courses: [
      {
        slug: 'sinh-hoc-te-bao-va-co-the',
        title: 'Sinh học THPT: Tế bào & Chuyển hóa năng lượng',
        description: 'Nội dung mẫu minh họa về cấu trúc tế bào nhân thực, màng sinh chất và quang hợp – hô hấp.',
        difficulty: 'HIGH_SCHOOL',
        gradeTag: 'Lớp 10–11',
        tags: ['Sinh học tế bào', 'Màng sinh chất', 'Chuyển hóa'],
        objectives: [
          'Phân biệt chức năng các bào quan chính trong tế bào nhân thực.',
          'So sánh cơ chế vận chuyển thụ động và chủ động các chất qua màng sinh chất.',
        ],
        units: [
          {
            title: 'Chương 1: Cấu trúc Tế bào & Vận chuyển màng',
            description: 'So sánh tế bào nhân sơ, nhân thực và vận chuyển các chất qua màng.',
            lessons: [
              { slug: 'cau-truc-te-bao-nhan-thuc', title: 'Cấu trúc tế bào nhân thực và các bào quan', summary: 'Vai trò của nhân, ti thể, lục lạp và lưới nội chất.', estimatedMinutes: 16 },
              { slug: 'van-chuyen-qua-mang-sinh-chat', title: 'Vận chuyển chủ động và thụ động qua màng', summary: 'Thẩm thấu, khuếch tán và bơm ion Na+/K+.', estimatedMinutes: 15 },
              { slug: 'ho-hap-te-bao-va-atp', title: 'Chu trình Krebs và tổng hợp ATP', summary: 'Cơ chế chuyển hóa năng lượng sinh học tại ti thể.', estimatedMinutes: 18, lessonType: 'OPTIONAL', isOptional: true },
              { slug: 'on-tap-sinh-hoc-te-bao', title: 'Ôn tập Sinh học Tế bào', summary: 'Hệ thống hóa cấu trúc bào quan và cân bằng nội môi.', estimatedMinutes: 15, lessonType: 'REVIEW', isReview: true },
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
        tags: ['Di truyền phân tử', 'DNA – RNA', 'Tiến hóa'],
        prerequisiteCourseSlugs: ['sinh-hoc-te-bao-va-co-the'],
        objectives: [
          'Trình bày cơ chế bán bảo toàn trong nhân đôi DNA và tổng hợp mRNA.',
          'Giải thích nguyên tắc bổ sung giữa codon và anticodon trong dịch mã.',
        ],
        units: [
          {
            title: 'Chương 1: Cơ chế Di truyền ở cấp độ Phân tử',
            description: 'Từ DNA đến RNA và tổng hợp chuỗi polypeptide.',
            lessons: [
              { slug: 'nhan-doi-dna-va-phien-ma', title: 'Cơ chế nhân đôi DNA và phiên mã', summary: 'Vai trò của enzyme DNA polymerase và RNA polymerase.', estimatedMinutes: 20 },
              { slug: 'ma-di-truyen-va-dich-ma', title: 'Mã di truyền và quá trình dịch mã ở ribosome', summary: 'Bộ ba mở đầu, bộ ba kết thúc và polysome.', estimatedMinutes: 20 },
              { slug: 'dot-bien-gene-va-sua-chua-dna', title: 'Đột biến điểm và cơ chế sửa sai DNA', summary: 'Phân loại đột biến thay thế, thêm hoặc mất cặp nucleotide.', estimatedMinutes: 18, lessonType: 'ADVANCED' },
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
        tags: ['Sinh học phân tử', 'Operon Lac', 'PCR'],
        prerequisiteCourseSlugs: ['di-truyen-hoc-va-tien-hoa'],
        objectives: [
          'Phân tích cơ chế đóng – mở cụm gene cấu trúc Z, Y, A trong Operon Lac.',
          'Thiết kế quy trình chu kì nhiệt khuếch đại DNA bằng phản ứng PCR.',
        ],
        units: [
          {
            title: 'Chuyên đề: Điều hòa biểu hiện gene & PCR',
            description: 'Mô hình Operon Lac và khuếch đại DNA.',
            lessons: [
              { slug: 'mo-hinh-operon-lac-va-pcr', title: 'Cơ chế điều hòa Operon Lac và phản ứng PCR', summary: 'Tương tác protein ức chế với vùng vận hành O và chu kì nhiệt PCR.', estimatedMinutes: 25 },
              { slug: 'cong-nghe-dna-tai-to-hop', title: 'Vector chuyển gene và DNA tái tổ hợp', summary: 'Enzyme cắt giới hạn và ứng dụng trong y sinh học.', estimatedMinutes: 22, lessonType: 'ADVANCED' },
            ],
          },
        ],
      },
    ],
  },
];

function buildDefaultActivityOutline(title: string, estimatedMinutes: number, isReview = false): ActivityOutlineItem[] {
  const warmup = Math.max(2, Math.round(estimatedMinutes * 0.15));
  const concept = Math.max(4, Math.round(estimatedMinutes * 0.4));
  const practice = Math.max(4, Math.round(estimatedMinutes * 0.3));
  const summary = Math.max(2, estimatedMinutes - warmup - concept - practice);

  return [
    {
      id: 'act-1',
      title: isReview ? 'Khởi động rà soát kiến thức trọng tâm' : `Khởi động trực quan: ${title}`,
      activityType: 'WARMUP',
      estimatedMinutes: warmup,
      description: 'Tình huống mở đầu kích hoạt kiến thức nền liên quan.',
    },
    {
      id: 'act-2',
      title: 'Khám phá lý thuyết & mô hình khoa học',
      activityType: 'CONCEPT',
      estimatedMinutes: concept,
      description: 'Đọc sơ đồ trực quan và hệ thống công thức trọng tâm.',
    },
    {
      id: 'act-3',
      title: 'Luyện tập tương tác (Sẵn sàng P3)',
      activityType: 'PRACTICE',
      estimatedMinutes: practice,
      description: 'Khung bài tập tương tác và kiểm tra mức độ thông hiểu.',
    },
    {
      id: 'act-4',
      title: 'Tổng kết & ghi nhận tiến độ',
      activityType: 'SUMMARY',
      estimatedMinutes: summary,
      description: 'Tóm tắt ghi nhớ cốt lõi trước khi mở khóa chặng tiếp theo.',
    },
  ];
}

function buildLessonObjectives(lessonTitle: string, summary: string): string[] {
  return [
    `Hiểu và trình bày được nội dung trọng tâm của ${lessonTitle}.`,
    summary ? `Vận dụng được kiến thức: ${summary}` : 'Liên hệ kiến thức vào bài tập khoa học thực tiễn.',
  ];
}

export function seedCurriculumIfEmpty(db: EduQuestDatabase): void {
  const existing = db.prepare('SELECT COUNT(*) AS count FROM subjects').get() as { count: number };
  const now = new Date().toISOString();

  if (existing.count === 0) {
    const insertSubject = db.prepare(`
      INSERT INTO subjects (id, slug, name, code, description, accent_color, icon_key, cover_image_url, theme_config_json, sort_order, publication_status, is_published, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PUBLISHED', 1, ?, ?)
    `);
    const insertCourse = db.prepare(`
      INSERT INTO courses (id, subject_id, slug, title, description, difficulty, grade_tag, cover_image_url, estimated_minutes, learning_objectives_json, sort_order, publication_status, is_published, is_demo_content, metadata_json, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PUBLISHED', 1, 1, ?, ?, ?)
    `);
    const insertUnit = db.prepare(`
      INSERT INTO units (id, course_id, title, description, learning_objectives_json, estimated_minutes, sort_order, publication_status, is_published, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'PUBLISHED', 1, ?, ?)
    `);
    const insertSection = db.prepare(`
      INSERT INTO sections (id, unit_id, title, description, sort_order, publication_status, is_published, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, 'PUBLISHED', 1, ?, ?)
    `);
    const insertLesson = db.prepare(`
      INSERT INTO lessons (id, unit_id, section_id, slug, title, summary, lesson_type, estimated_minutes, learning_objectives_json, activity_outline_json, is_optional, is_review, sort_order, publication_status, is_published, extensible_config_json, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PUBLISHED', 1, ?, ?, ?)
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
          subject.coverImageUrl,
          JSON.stringify(subject.themeConfig),
          subjectIndex + 1,
          now,
          now,
        );

        subject.courses.forEach((course, courseIndex) => {
          const courseId = crypto.randomUUID();
          const courseMinutes = course.units.reduce(
            (sum, u) => sum + u.lessons.reduce((ls, l) => ls + l.estimatedMinutes, 0),
            0,
          );
          insertCourse.run(
            courseId,
            subjectId,
            course.slug,
            course.title,
            course.description,
            course.difficulty,
            course.gradeTag,
            subject.coverImageUrl,
            Math.max(30, courseMinutes),
            JSON.stringify(course.objectives ?? []),
            courseIndex + 1,
            JSON.stringify({ source: subject.slug === 'hoa-hoc' ? 'SGK_KNTT_DEMO' : 'SAMPLE_DEMO' }),
            now,
            now,
          );

          course.units.forEach((unit, unitIndex) => {
            const unitId = crypto.randomUUID();
            const unitMinutes = unit.lessons.reduce((ls, l) => ls + l.estimatedMinutes, 0);
            insertUnit.run(
              unitId,
              courseId,
              unit.title,
              unit.description,
              JSON.stringify([unit.description]),
              Math.max(15, unitMinutes),
              unitIndex + 1,
              now,
              now,
            );

            // Split unit lessons into Section 1 (core/foundations) & Section 2 (practice/review) when >= 3 lessons
            const hasTwoSections = unit.lessons.length >= 3;
            const splitIndex = hasTwoSections ? Math.ceil(unit.lessons.length * 0.6) : unit.lessons.length;

            const section1Id = crypto.randomUUID();
            insertSection.run(
              section1Id,
              unitId,
              hasTwoSections ? 'Phần 1: Kiến thức nền tảng' : 'Phần 1: Nội dung trọng tâm',
              'Các bài học xây dựng khái niệm cốt lõi và quy luật khoa học.',
              1,
              now,
              now,
            );

            let section2Id: string | null = null;
            if (hasTwoSections) {
              section2Id = crypto.randomUUID();
              insertSection.run(
                section2Id,
                unitId,
                'Phần 2: Vận dụng, Mở rộng & Ôn tập',
                'Tổng hợp kiến thức, bài tự chọn mở rộng và hệ thống hóa chương.',
                2,
                now,
                now,
              );
            }

            unit.lessons.forEach((lesson, lessonIndex) => {
              const lessonId = crypto.randomUUID();
              const targetSectionId = lessonIndex < splitIndex ? section1Id : (section2Id ?? section1Id);
              const isReview = Boolean(lesson.isReview || lesson.title.toLowerCase().includes('ôn tập'));
              const isOptional = Boolean(lesson.isOptional);
              const lessonType =
                lesson.lessonType ?? (isReview ? 'REVIEW' : isOptional ? 'OPTIONAL' : 'CONCEPT');

              insertLesson.run(
                lessonId,
                unitId,
                targetSectionId,
                lesson.slug,
                lesson.title,
                lesson.summary,
                lessonType,
                lesson.estimatedMinutes,
                JSON.stringify(lesson.objectives ?? buildLessonObjectives(lesson.title, lesson.summary)),
                JSON.stringify(buildDefaultActivityOutline(lesson.title, lesson.estimatedMinutes, isReview)),
                isOptional ? 1 : 0,
                isReview ? 1 : 0,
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

  // Always ensure P2 metadata, tags, requirements & Learning Paths exist (safe for upgraded P1 DBs)
  seedP2LearningPathsAndMetadata(db);
  // Always ensure P3 interactive question bank & lesson activities exist (safe for upgraded P1/P2 DBs)
  seedP3QuestionBankAndActivities(db);
  // Always ensure P4 gamification policy, levels, achievements, and reward shop exist
  seedP4Gamification(db);
}

export function seedP2LearningPathsAndMetadata(db: EduQuestDatabase): void {
  const existingPaths = db.prepare('SELECT COUNT(*) AS count FROM learning_paths').get() as {
    count: number;
  };
  if (existingPaths.count > 0) {
    return;
  }

  const now = new Date().toISOString();

  db.exec('BEGIN');
  try {
    // 1. Enrich subjects with theme/cover metadata if missing
    const subjectMetaBySlug = new Map(SEED_CURRICULUM.map((s) => [s.slug, s]));
    const dbSubjects = db.prepare('SELECT id, slug FROM subjects').all() as Array<{
      id: string;
      slug: string;
    }>;
    for (const s of dbSubjects) {
      const meta = subjectMetaBySlug.get(s.slug);
      if (meta) {
        db.prepare(
          'UPDATE subjects SET cover_image_url = COALESCE(cover_image_url, ?), theme_config_json = ? WHERE id = ?',
        ).run(meta.coverImageUrl, JSON.stringify(meta.themeConfig), s.id);
      }
    }

    // 2. Enrich courses with tags, requirements, objectives, estimated minutes
    const courseMetaBySlug = new Map<string, { meta: SeedCourse; cover: string }>();
    for (const s of SEED_CURRICULUM) {
      for (const c of s.courses) {
        courseMetaBySlug.set(c.slug, { meta: c, cover: s.coverImageUrl });
      }
    }

    const dbCourses = db
      .prepare('SELECT id, slug, title FROM courses ORDER BY sort_order ASC')
      .all() as Array<{ id: string; slug: string; title: string }>;
    const courseIdBySlug = new Map(dbCourses.map((c) => [c.slug, c.id]));

    const insertTag = db.prepare(`
      INSERT OR IGNORE INTO course_tags (id, course_id, tag, slug, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    const insertReq = db.prepare(`
      INSERT INTO course_requirements (id, course_id, required_course_id, requirement_text, sort_order, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    for (const dbCourse of dbCourses) {
      const entry = courseMetaBySlug.get(dbCourse.slug);
      const totalMinsRow = db
        .prepare(`
          SELECT COALESCE(SUM(l.estimated_minutes), 0) AS mins
          FROM lessons l
          INNER JOIN units u ON u.id = l.unit_id
          WHERE u.course_id = ?
        `)
        .get(dbCourse.id) as { mins: number };

      const objectives = entry?.meta.objectives ?? [
        `Nắm vững các khái niệm cốt lõi trong khóa học ${dbCourse.title}.`,
      ];

      db.prepare(
        `UPDATE courses
         SET cover_image_url = COALESCE(cover_image_url, ?),
             estimated_minutes = ?,
             learning_objectives_json = ?
         WHERE id = ?`,
      ).run(
        entry?.cover ?? '/src/assets/images/hero_eduquest_lab_1797173368416.jpg',
        Math.max(30, totalMinsRow.mins),
        JSON.stringify(objectives),
        dbCourse.id,
      );

      const tags = entry?.meta.tags ?? ['Khoa học', 'EduQuest'];
      tags.forEach((tagText) => {
        const tagSlug = tagText
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '');
        insertTag.run(crypto.randomUUID(), dbCourse.id, tagText, tagSlug || 'tag', now, now);
      });

      const reqSlugs = entry?.meta.prerequisiteCourseSlugs ?? [];
      reqSlugs.forEach((reqSlug, idx) => {
        const reqCourseId = courseIdBySlug.get(reqSlug) ?? null;
        const reqCourseTitle = dbCourses.find((c) => c.slug === reqSlug)?.title ?? reqSlug;
        insertReq.run(
          crypto.randomUUID(),
          dbCourse.id,
          reqCourseId,
          `Khuyến nghị hoàn thành nền tảng: ${reqCourseTitle}`,
          idx + 1,
          now,
          now,
        );
      });
    }

    // 3. Ensure lessons have P2 objectives & activity_outline_json populated (for upgraded P1 DBs)
    const dbLessons = db
      .prepare('SELECT id, title, summary, estimated_minutes, is_review, learning_objectives_json, activity_outline_json FROM lessons')
      .all() as Array<{
      id: string;
      title: string;
      summary: string;
      estimated_minutes: number;
      is_review: number;
      learning_objectives_json: string;
      activity_outline_json: string;
    }>;

    const updateLessonMeta = db.prepare(`
      UPDATE lessons
      SET learning_objectives_json = ?, activity_outline_json = ?, is_review = ?
      WHERE id = ?
    `);

    for (const l of dbLessons) {
      const isRev = l.is_review === 1 || l.title.toLowerCase().includes('ôn tập');
      const needsObj = !l.learning_objectives_json || l.learning_objectives_json === '[]';
      const needsAct = !l.activity_outline_json || l.activity_outline_json === '[]';
      if (needsObj || needsAct) {
        updateLessonMeta.run(
          needsObj ? JSON.stringify(buildLessonObjectives(l.title, l.summary)) : l.learning_objectives_json,
          needsAct
            ? JSON.stringify(buildDefaultActivityOutline(l.title, l.estimated_minutes, isRev))
            : l.activity_outline_json,
          isRev ? 1 : 0,
          l.id,
        );
      }
    }

    // 4. Generate rich DAG Learning Paths (Linear + Branching + Multi-Prereq + Checkpoints) for every course
    const insertPath = db.prepare(`
      INSERT INTO learning_paths (id, course_id, title, slug, description, is_default, publication_status, version, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, 1, 'PUBLISHED', 1, ?, ?)
    `);
    const insertNode = db.prepare(`
      INSERT INTO learning_path_nodes (id, learning_path_id, lesson_id, unit_id, section_id, node_type, title, description, lane, tier_index, sort_order, is_required, publication_status, metadata_json, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PUBLISHED', '{}', ?, ?)
    `);
    const insertEdge = db.prepare(`
      INSERT OR IGNORE INTO learning_path_edges (id, learning_path_id, source_node_id, target_node_id, edge_type, min_required_status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertLessonPrereq = db.prepare(`
      INSERT OR IGNORE INTO lesson_prerequisites (id, lesson_id, prerequisite_lesson_id, required_status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    for (const course of dbCourses) {
      const pathId = crypto.randomUUID();
      insertPath.run(
        pathId,
        course.id,
        `Lộ trình học tập: ${course.title}`,
        `${course.slug}-lo-trinh-chuan`,
        'Lộ trình DAG kết hợp chặng chính, nhánh tự chọn/nâng cao và điểm kiểm tra cuối chương.',
        now,
        now,
      );

      const units = db
        .prepare('SELECT id, title, sort_order FROM units WHERE course_id = ? ORDER BY sort_order ASC')
        .all(course.id) as Array<{ id: string; title: string; sort_order: number }>;

      let tier = 0;
      let sortOrder = 0;
      let previousUnitEndNodeId: string | null = null;
      let previousUnitEndLessonId: string | null = null;

      for (const unit of units) {
        const unitLessons = db
          .prepare(`
            SELECT id, section_id, title, summary, lesson_type, is_optional, is_review, sort_order
            FROM lessons
            WHERE unit_id = ?
            ORDER BY sort_order ASC
          `)
          .all(unit.id) as Array<{
          id: string;
          section_id: string | null;
          title: string;
          summary: string;
          lesson_type: string;
          is_optional: number;
          is_review: number;
          sort_order: number;
        }>;

        if (unitLessons.length === 0) continue;

        let lastCoreNodeId: string | null = previousUnitEndNodeId;
        let lastCoreLessonId: string | null = previousUnitEndLessonId;
        const unitBranchNodeIds: string[] = [];
        const unitBranchLessonIds: string[] = [];

        for (let idx = 0; idx < unitLessons.length; idx += 1) {
          const lesson = unitLessons[idx];
          const isOptional = lesson.is_optional === 1 || lesson.lesson_type === 'OPTIONAL';
          const isReview = lesson.is_review === 1 || lesson.lesson_type === 'REVIEW';
          const isAdvanced = lesson.lesson_type === 'ADVANCED';

          // Place optional or advanced lessons in side branches when there are >= 3 lessons in the unit
          const useBranchLane = unitLessons.length >= 3 && (isOptional || (isAdvanced && idx > 0 && idx < unitLessons.length - 1));
          const lane = isOptional && useBranchLane
            ? 'BRANCH_LEFT'
            : isAdvanced && useBranchLane
              ? 'BRANCH_RIGHT'
              : 'CORE';

          const nodeType = isReview
            ? 'REVIEW_LESSON'
            : isOptional
              ? 'OPTIONAL_LESSON'
              : isAdvanced
                ? 'ADVANCED_BRANCH'
                : 'CORE_LESSON';

          if (!useBranchLane) {
            tier += 1;
          }
          sortOrder += 1;
          const nodeId = crypto.randomUUID();

          insertNode.run(
            nodeId,
            pathId,
            lesson.id,
            unit.id,
            lesson.section_id,
            nodeType,
            lesson.title,
            lesson.summary,
            lane,
            tier,
            sortOrder,
            isOptional ? 0 : 1,
            now,
            now,
          );

          if (useBranchLane) {
            if (lastCoreNodeId) {
              insertEdge.run(
                crypto.randomUUID(),
                pathId,
                lastCoreNodeId,
                nodeId,
                'BRANCH',
                'COMPLETED',
                now,
                now,
              );
            }
            if (lastCoreLessonId) {
              insertLessonPrereq.run(
                crypto.randomUUID(),
                lesson.id,
                lastCoreLessonId,
                'COMPLETED',
                now,
                now,
              );
            }
            if (!isOptional) {
              unitBranchNodeIds.push(nodeId);
              unitBranchLessonIds.push(lesson.id);
            }
          } else {
            // Core or Review node
            if (lastCoreNodeId) {
              insertEdge.run(
                crypto.randomUUID(),
                pathId,
                lastCoreNodeId,
                nodeId,
                isReview ? 'REVIEW_LINK' : 'SEQUENCE',
                'COMPLETED',
                now,
                now,
              );
            }
            if (lastCoreLessonId) {
              insertLessonPrereq.run(
                crypto.randomUUID(),
                lesson.id,
                lastCoreLessonId,
                'COMPLETED',
                now,
                now,
              );
            }

            // Multi-prerequisite convergence: Review lesson or final lesson converges any required advanced branch
            if (isReview && unitBranchNodeIds.length > 0) {
              for (const bNodeId of unitBranchNodeIds) {
                insertEdge.run(
                  crypto.randomUUID(),
                  pathId,
                  bNodeId,
                  nodeId,
                  'PREREQUISITE',
                  'COMPLETED',
                  now,
                  now,
                );
              }
              for (const bLessonId of unitBranchLessonIds) {
                insertLessonPrereq.run(
                  crypto.randomUUID(),
                  lesson.id,
                  bLessonId,
                  'COMPLETED',
                  now,
                  now,
                );
              }
              unitBranchNodeIds.length = 0;
              unitBranchLessonIds.length = 0;
            }

            lastCoreNodeId = nodeId;
            lastCoreLessonId = lesson.id;
          }
        }

        // Add Checkpoint / Chapter Assessment milestone node at the end of every unit
        tier += 1;
        sortOrder += 1;
        const checkpointId = crypto.randomUUID();
        const isLastUnit = unit.sort_order === units[units.length - 1]?.sort_order;
        insertNode.run(
          checkpointId,
          pathId,
          null,
          unit.id,
          null,
          isLastUnit ? 'CHAPTER_ASSESSMENT' : 'CHECKPOINT',
          isLastUnit ? `Tổng kết & Đánh giá: ${unit.title}` : `Mốc kiểm tra: ${unit.title}`,
          'Cột mốc mở khóa chặng tiếp theo (hệ thống đánh giá chi tiết sẽ kết nối ở P3).',
          'CORE',
          tier,
          sortOrder,
          1,
          now,
          now,
        );

        if (lastCoreNodeId) {
          insertEdge.run(
            crypto.randomUUID(),
            pathId,
            lastCoreNodeId,
            checkpointId,
            'SEQUENCE',
            'COMPLETED',
            now,
            now,
          );
        }
        // Converge any remaining required branch nodes into checkpoint
        for (const bNodeId of unitBranchNodeIds) {
          insertEdge.run(
            crypto.randomUUID(),
            pathId,
            bNodeId,
            checkpointId,
            'PREREQUISITE',
            'COMPLETED',
            now,
            now,
          );
        }

        // Note: Next unit's first lesson depends on lastCoreNodeId (or checkpointId -> resolved through lesson prerequisites)
        previousUnitEndNodeId = checkpointId;
        previousUnitEndLessonId = lastCoreLessonId;
      }
    }

    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
