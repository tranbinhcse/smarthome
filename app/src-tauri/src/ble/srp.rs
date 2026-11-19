//! SRP6a phía client, khớp từng byte với `esp_srp.c` của ESP-IDF (protocomm Security 2):
//! nhóm 3072 bit (RFC 5054), g = 5, SHA-512.
//!
//! - k = H(N | pad(g)), u = H(pad(A) | pad(B)), x = H(s | H(I ":" P)), v = g^x
//! - S = (B - k·v)^(a + u·x) mod N, K = H(S) (S không đệm)
//! - M = H(H(N) xor H(pad(g)) | H(I) | s | A | B | K), H_AMK = H(A | M | K)
//!
//! A gửi đi luôn đủ độ dài N; bo giữ nguyên byte A nhận được và băm lại đúng chuỗi đó.

use num_bigint::BigUint;
use sha2::Digest;

const N_3072: &str = "FFFFFFFFFFFFFFFFC90FDAA22168C234C4C6628B80DC1CD129024E088A67CC74020BBEA63B139B22514A08798E3404DDEF9519B3CD3A431B302B0A6DF25F14374FE1356D6D51C245E485B576625E7EC6F44C42E9A637ED6B0BFF5CB6F406B7EDEE386BFB5A899FA5AE9F24117C4B1FE649286651ECE45B3DC2007CB8A163BF0598DA48361C55D39A69163FA8FD24CF5F83655D23DCA3AD961C62F356208552BB9ED529077096966D670C354E4ABC9804F1746C08CA18217C32905E462E36CE3BE39E772C180E86039B2783A2EC07A28FB5C55DF06F4C52C9DE2BCBF6955817183995497CEA956AE515D2261898FA051015728E5A8AAAC42DAD33170D04507A33A85521ABDF1CBA64ECFB850458DBEF0A8AEA71575D060C7DB3970F85A6E1E4C7ABF5AE8CDB0933D71E8C94E04A25619DCEE3D2261AD2EE6BF12FFA06D98A0864D87602733EC86A64521F2B18177B200CBBE117577A615D6C770988C0BAD946E208E24FA074E5AB3143DB5BFCE0FD108E4B82D120A93AD2CAFFFFFFFFFFFFFFFF";

pub struct Group {
    pub n: BigUint,
    pub g: BigUint,
}

impl Group {
    pub fn esp() -> Group {
        Group { n: BigUint::parse_bytes(N_3072.as_bytes(), 16).unwrap(), g: BigUint::from(5u8) }
    }

    pub fn len(&self) -> usize {
        self.n.bits().div_ceil(8) as usize
    }

    /// Số lớn ra byte big-endian, đệm 0 bên trái cho đủ độ dài N.
    pub fn pad(&self, x: &BigUint) -> Vec<u8> {
        let b = x.to_bytes_be();
        let mut out = vec![0; self.len().saturating_sub(b.len())];
        out.extend(b);
        out
    }
}

fn h<D: Digest>(parts: &[&[u8]]) -> Vec<u8> {
    let mut d = D::new();
    for p in parts {
        d.update(p);
    }
    d.finalize().to_vec()
}

fn int(b: &[u8]) -> BigUint {
    BigUint::from_bytes_be(b)
}

pub fn x<D: Digest>(salt: &[u8], user: &str, pass: &str) -> BigUint {
    let inner = h::<D>(&[user.as_bytes(), b":", pass.as_bytes()]);
    int(&h::<D>(&[salt, &inner]))
}

#[cfg(test)]
pub fn verifier<D: Digest>(g: &Group, salt: &[u8], user: &str, pass: &str) -> BigUint {
    g.g.modpow(&x::<D>(salt, user, pass), &g.n)
}

pub fn k<D: Digest>(g: &Group) -> BigUint {
    int(&h::<D>(&[&g.pad(&g.n), &g.pad(&g.g)]))
}

pub fn u<D: Digest>(g: &Group, a_pub: &BigUint, b_pub: &BigUint) -> BigUint {
    int(&h::<D>(&[&g.pad(a_pub), &g.pad(b_pub)]))
}

/// Bí mật chung phía client: S = (B - k·v)^(a + u·x) mod N.
pub fn premaster<D: Digest>(g: &Group, a: &BigUint, b_pub: &BigUint, x: &BigUint) -> BigUint {
    let a_pub = g.g.modpow(a, &g.n);
    let kv = (k::<D>(g) * g.g.modpow(x, &g.n)) % &g.n;
    let base = (b_pub + &g.n - kv) % &g.n;
    base.modpow(&(a + u::<D>(g, &a_pub, b_pub) * x), &g.n)
}

pub struct Client {
    a: BigUint,
    /// A đã đệm đủ độ dài N, đúng chuỗi byte gửi cho bo.
    pub a_pub: Vec<u8>,
}

pub struct Proofs {
    /// M gửi cho bo.
    pub m: Vec<u8>,
    /// H(A | M | K) bo phải trả về.
    pub expect: Vec<u8>,
    /// K = H(S), 64 byte; AES-256-GCM dùng 32 byte đầu.
    pub key: Vec<u8>,
}

impl Client {
    // ponytail: modpow của num-bigint không chạy thời gian hằng; a là số ngẫu nhiên dùng một lần trên điện thoại,
    // đổi sang crypto-bigint nếu cần chống kênh phụ thời gian.
    pub fn new(g: &Group, a: BigUint) -> Client {
        let a_pub = g.pad(&g.g.modpow(&a, &g.n));
        Client { a, a_pub }
    }

    pub fn random(g: &Group) -> Client {
        Client::new(g, int(&rand::random::<[u8; 32]>()))
    }

    pub fn proofs<D: Digest>(&self, g: &Group, user: &str, pass: &str, salt: &[u8], b_bytes: &[u8]) -> Result<Proofs, String> {
        let b_pub = int(b_bytes);
        if (&b_pub % &g.n) == BigUint::ZERO {
            return Err("bo gửi khoá công khai không hợp lệ".into());
        }
        if u::<D>(g, &int(&self.a_pub), &b_pub) == BigUint::ZERO {
            return Err("bo gửi khoá công khai không hợp lệ".into());
        }
        let s = premaster::<D>(g, &self.a, &b_pub, &x::<D>(salt, user, pass));
        let key = h::<D>(&[&s.to_bytes_be()]);
        let hn = h::<D>(&[&g.pad(&g.n)]);
        let hg = h::<D>(&[&g.pad(&g.g)]);
        let hng: Vec<u8> = hn.iter().zip(&hg).map(|(a, b)| a ^ b).collect();
        let m = h::<D>(&[&hng, &h::<D>(&[user.as_bytes()]), salt, &self.a_pub, b_bytes, &key]);
        let expect = h::<D>(&[&self.a_pub, &m, &key]);
        Ok(Proofs { m, expect, key })
    }
}

#[cfg(test)]
pub(crate) mod tests {
    use super::*;
    use sha2::Sha512;

    pub fn unhex(s: &str) -> Vec<u8> {
        let s: String = s.chars().filter(|c| c.is_ascii_hexdigit()).collect();
        (0..s.len()).step_by(2).map(|i| u8::from_str_radix(&s[i..i + 2], 16).unwrap()).collect()
    }

    fn big(s: &str) -> BigUint {
        int(&unhex(s))
    }

    /// Salt và verifier của ví dụ `examples/provisioning/wifi_prov_mgr` trong ESP-IDF
    /// (username "wifiprov", password "abcd1234").
    pub const ESP_SALT: &str = "036ee0c7bcb9eda84c9eac97d93decf4";
    pub const ESP_VERIFIER: &str = "
        7c7c85476508946dd636af37d7e8914378cffd616c59d2f83908127238de9e24a470261cdfa903c2b270e7b13224da11
        1d9718dc607208cc9ac90c4827e2ae89aa1625b804d21a9b3a8f37f6e43a712ee127866eadce28ff5446601fb99687dc
        5740a7d46cc97754dc1682f0ed356ac470ad3d90b5819470d7bc65b2d518e02ec3a5f968dd647bb8b73c9cfc00d8717e
        b79a7cb1b7c2c318342932433e0099e98294e3d82ab09629b7df0e5f08334076529132009f972c896c391ec828054417
        3f68028a9f4461d1f5a17e5a70d2c72381cb3868e42c20bc40577617bd08b896bc26eb32466935058c1570d91be9becc
        a938a667f0ad5013197264bf52c234e21b11797472bd345bb1e2fd6673fe716474d04ebc51241940870e9240e621e72d
        4e37762f2ee268c789e8321342068484534ab30c1b4c8d1c519719abae77ffdbecf0109534336bcb3e840fb9d85fb8a0
        b855533e70f718f5ce7b4ebf27cecea8b3be40c5c532293e71649ede8cf675a1e6f653c831a878de5040f762de36b2ba";

    #[test]
    fn verifier_matches_espressif_example() {
        let g = Group::esp();
        let v = verifier::<Sha512>(&g, &unhex(ESP_SALT), "wifiprov", "abcd1234");
        assert_eq!(v.to_bytes_be(), unhex(ESP_VERIFIER));
    }

    /// RFC 5054 phụ lục B (nhóm 1024 bit, SHA-1): cùng công thức k, x, v, u, A, S.
    #[test]
    fn rfc5054_appendix_b() {
        type Sha1 = sha1::Sha1;
        let g = Group {
            n: BigUint::parse_bytes(b"EEAF0AB9ADB38DD69C33F80AFA8FC5E86072618775FF3C0B9EA2314C9C256576D674DF7496EA81D3383B4813D692C6E0E0D5D8E250B98BE48E495C1D6089DAD15DC7D7B46154D6B6CE8EF4AD69B15D4982559B297BCF1885C529F566660E57EC68EDBC3C05726CC02FD4CBF4976EAA9AFD5138FE8376435B9FC61D2FC0EB06E3", 16).unwrap(),
            g: BigUint::from(2u8),
        };
        let s = unhex("BEB25379 D1A8581E B5A72767 3A2441EE");
        assert_eq!(k::<Sha1>(&g), big("7556AA04 5AEF2CDD 07ABAF0F 665C3E81 8913186F"));
        let x = x::<Sha1>(&s, "alice", "password123");
        assert_eq!(x, big("94B7555A ABE9127C C58CCF49 93DB6CF8 4D16C124"));
        assert_eq!(
            verifier::<Sha1>(&g, &s, "alice", "password123"),
            big("7E273DE8 696FFC4F 4E337D05 B4B375BE B0DDE156 9E8FA00A 9886D812 9BADA1F1 822223CA 1A605B53 0E379BA4 729FDC59 F105B478 7E5186F5 C671085A 1447B52A 48CF1970 B4FB6F84 00BBF4CE BFBB1681 52E08AB5 EA53D15C 1AFF87B2 B9DA6E04 E058AD51 CC72BFC9 033B564E 26480D78 E955A5E2 9E7AB245 DB2BE315 E2099AFB")
        );
        let a = big("60975527 035CF2AD 1989806F 0407210B C81EDC04 E2762A56 AFD529DD DA2D4393");
        let b_pub = big("BD0C6151 2C692C0C B6D041FA 01BB152D 4916A1E7 7AF46AE1 05393011 BAF38964 DC46A067 0DD125B9 5A981652 236F99D9 B681CBF8 7837EC99 6C6DA044 53728610 D0C6DDB5 8B318885 D7D82C7F 8DEB75CE 7BD4FBAA 37089E6F 9C6059F3 88838E7A 00030B33 1EB76840 910440B1 B27AAEAE EB4012B7 D7665238 A8E3FB00 4B117B58");
        let client = Client::new(&g, a.clone());
        assert_eq!(
            int(&client.a_pub),
            big("61D5E490 F6F1B795 47B0704C 436F523D D0E560F0 C64115BB 72557EC4 4352E890 3211C046 92272D8B 2D1A5358 A2CF1B6E 0BFCF99F 921530EC 8E393561 79EAE45E 42BA92AE ACED8251 71E1E8B9 AF6D9C03 E1327F44 BE087EF0 6530E69F 66615261 EEF54073 CA11CF58 58F0EDFD FE15EFEA B349EF5D 76988A36 72FAC47B 0769447B")
        );
        assert_eq!(u::<Sha1>(&g, &int(&client.a_pub), &b_pub), big("CE38B959 3487DA98 554ED47D 70A7AE5F 462EF019"));
        assert_eq!(
            premaster::<Sha1>(&g, &a, &b_pub, &x),
            big("B0DC82BA BCF30674 AE450C02 87745E79 90A3381F 63B387AA F271A10D 233861E3 59B48220 F7C4693C 9AE12B0A 6F67809F 0876E2D0 13800D6C 41BB59B6 D5979B5C 00A172B4 A2A5903A 0BDCAF8A 709585EB 2AFAFA8F 3499B200 210DCC1F 10EB3394 3CD67FC8 8A2F39A4 BE5BEC4E C0A3212D C346D7E4 74B29EDE 8A469FFE CA686E5A")
        );
    }

    /// M, H_AMK và K tính bằng công thức của `esp_prov/security/srp6a.py` (Python, số nguyên lớn riêng),
    /// với salt/verifier của ví dụ Espressif, a và b cố định.
    #[test]
    fn proofs_match_esp_prov_formulas() {
        let g = Group::esp();
        let a = big("c9bf95ef4bede8ad12c898760bf257279bec13bf4d12bc504d5a6a75281d75f3");
        let b_bytes = unhex("f0a8adfa7445d24cf5411070abe32821794d8ca4b75c1350cf605a5811cf6d9b2ad9779b3ef52854942f800a34e3132b03adb474ede1b67366c82dc376ae6213904dfb269b2d4309ff9ecea83926be23114b143e39806cfbe9a51bee9e2e54c7bc033266476f9c0d13d0d24398db6bae21dc734d5d2681a8a45c2befa01c11e92a6f7f7354dd74e5c0d91ac14c0965faa682346f12d0d2e24645bf7d1c7f2136ae00f704a43fd43f81ef26bc339e4d48a36132abacc864c8f6a597bce3f028c6cbe0bb612658f5cd633d3f1f4424518271322bf2135691ed77c5922b8d729ce669601ad577f0bcb3c620a2f2d295ea69c45db00eba27714a54e868cf869cfd04f2e3c5b895d73cf6ae442e485b781184fa5cf70ed3bffeee7dff4b96c0a69ceb3cb5ce256c37f512a43565270c231513a553a3de98d498fc1c6be87ffcd75a16838c0268fbedd25051ce2527292407b618204cefa0e20d66aeeba92df8517698fe46e7c30bbc90719246cff677e615bf57f9d9ce6481ff895190a0dec47608e0");
        let p = Client::new(&g, a).proofs::<Sha512>(&g, "wifiprov", "abcd1234", &unhex(ESP_SALT), &b_bytes).unwrap();
        assert_eq!(p.key, unhex("c30d70ee8077441420152f85f097f9f848740e442cd9df836ac0baafb75069cb29ae89613b2fd42aa1984a2ee757dc1ec139774c2a4755f5c2cadd30a949808c"));
        assert_eq!(p.m, unhex("e06f6f20a887efcae9a7071a74e3021b2911669ee5cbfc4e432ecfb3205a547135c3494af36b9f5a91db028bb4aac5aeb72bcc9abb56ff18905ad490b8318e7c"));
        assert_eq!(p.expect, unhex("8f3e9546c33df9f59475ef122999163c4403ca807bd3598cf3f15c60bca5bbd90a80549b8939ae26c62ab2356323e4005bae5d927583b442fcc78b231a34c67b"));
    }

    #[test]
    fn rejects_zero_b() {
        let g = Group::esp();
        let c = Client::random(&g);
        assert!(c.proofs::<Sha512>(&g, "u", "p", b"salt", &g.pad(&g.n)).is_err());
    }
}
