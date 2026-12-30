# Changelog

What each release changed for you, newest first. Each line is a commit's summary, linked to its full description and diff.

## 2.0.19 - 2026-12-30

### Features

- Require @internetdata/internetdata 3.11.0: an async ipSelector is awaited, changing an answer no longer changes the cached one, a base URL with an @ past its host is refused, and allowBots knows three more crawlers ([`ea31f81`](https://github.com/internetdata/sdk-nodejs-nextjs/commit/ea31f811741acb776654692279501d384d31619d))

## 2.0.18 - 2026-12-29

### Fixes

- Require @internetdata/internetdata 3.10.1: an address written with its port is checked, an async skip is awaited, a base URL whose password would send the key elsewhere is refused, and allowBots knows three more crawlers ([`077757c`](https://github.com/internetdata/sdk-nodejs-nextjs/commit/077757c172c6c61f5403e791bfd8a776cf2a7e68))

## 2.0.17 - 2026-12-28

### Features

- Require @internetdata/internetdata 3.10.0: a proxy says how it matched, a rejecting onWarn or onError no longer ends the process, and allowBots knows five more crawlers ([`fa0e903`](https://github.com/internetdata/sdk-nodejs-nextjs/commit/fa0e90345ba78b49e0313bf2d44e9fc711f45d1d))

## 2.0.16 - 2026-12-27

### Fixes

- Require @internetdata/internetdata 3.9.1: cached answers expire on Cloudflare Workers, a throwing onWarn no longer stops the app, and allowBots knows four more crawlers ([`5958d17`](https://github.com/internetdata/sdk-nodejs-nextjs/commit/5958d1713482350fac41a8820b2650aa388abb7e))

## 2.0.15 - 2026-12-26

### Features

- Require @internetdata/internetdata 3.9.0: a wrong base URL is logged, a place carries its region, and allowBots knows eight more crawlers ([`78b1102`](https://github.com/internetdata/sdk-nodejs-nextjs/commit/78b1102d473bcae6547e35195c6f3b214f8d0f5d))

## 2.0.14 - 2026-12-25

### Fixes

- Keep a visitor's x-internetdata off what onBlocked passes to your app ([`95adfff`](https://github.com/internetdata/sdk-nodejs-nextjs/commit/95adfff95fb59a7d5048447f8eae99fb19f105c0))
- Take a visitor's x-internetdata off the request before onBlocked runs ([`7ce0634`](https://github.com/internetdata/sdk-nodejs-nextjs/commit/7ce063499cc57c7b74c86c025be4ea67d427f811))
- Require @internetdata/internetdata 3.8.1: a condition list entry that names nothing is refused, and allowBots knows seven more crawlers ([`3971fc8`](https://github.com/internetdata/sdk-nodejs-nextjs/commit/3971fc802ae604865cf3f7f0ffcb1de1675242fe))

## 2.0.13 - 2026-12-24

### Features

- Require @internetdata/internetdata 3.8.0: the guard's lookup says when a crawler's agent was withheld, and an empty entry in a condition list no longer matches everything ([`ca7c295`](https://github.com/internetdata/sdk-nodejs-nextjs/commit/ca7c29515a7cce6be9adde70ea434a10893b60a1))

### Fixes

- Refuse with the default 403 when onBlocked returns nothing ([`0fe9ce1`](https://github.com/internetdata/sdk-nodejs-nextjs/commit/0fe9ce12c32b075300d8e3010b403747ff0adb9e))

## 2.0.12 - 2026-12-24

### Features

- Require @internetdata/internetdata 3.7.0: a refused key and a failed lookup are logged, and a long User-Agent no longer gets past a block ([`7090dc5`](https://github.com/internetdata/sdk-nodejs-nextjs/commit/7090dc5764b02c7e77c5f40d405ffbf25cd38419))

## 2.0.11 - 2026-12-23

### Fixes

- Require @internetdata/internetdata 3.6.3: its calls are sent under Deno too ([`e6f489d`](https://github.com/internetdata/sdk-nodejs-nextjs/commit/e6f489deb2be2643a1cd2145a05a43704a9d75ec))

## 2.0.10 - 2026-12-23

### Fixes

- Require @internetdata/internetdata 3.6.2: the middleware warns once of a non-public client address, whatever the address ([`1192859`](https://github.com/internetdata/sdk-nodejs-nextjs/commit/1192859fc8de1aab5a914bfb432c3579581204ff))
- README: an address with no key has a quota of its own too ([`d9da88d`](https://github.com/internetdata/sdk-nodejs-nextjs/commit/d9da88d5d3ba906de2014f04b45550b5a195b423))

## 2.0.9 - 2026-12-21

### Fixes

- Require @internetdata/internetdata 3.6.1: a NaN bound is refused when it is built ([`857f410`](https://github.com/internetdata/sdk-nodejs-nextjs/commit/857f410e4a0d9e5e7771dbd6049394785a3a1822))
- Test corpus: six more crawler terms ([`73c0bad`](https://github.com/internetdata/sdk-nodejs-nextjs/commit/73c0badb84e9517945931b2d89ed07506d181eab))
- Test corpus: six more crawler terms ([`c92fa0a`](https://github.com/internetdata/sdk-nodejs-nextjs/commit/c92fa0aa94ce7a8b5c368daa4d9187c25f4b0596))
- Test corpus: seven more crawler terms ([`01d5de0`](https://github.com/internetdata/sdk-nodejs-nextjs/commit/01d5de00bc1bf98158320796b2c6a7cde565aaab))
- Test corpus: two more crawler terms, and seven agents that are no crawler ([`5565378`](https://github.com/internetdata/sdk-nodejs-nextjs/commit/556537861a1093ddeeb7083a7da20dd0c258bdee))
- Test corpus: a bogon's is_place and place, and four more crawler terms ([`e593949`](https://github.com/internetdata/sdk-nodejs-nextjs/commit/e593949653e29c8bd8164e0e1d9e0d248851c3e0))

## 2.0.8 - 2026-12-16

### Features

- Require @internetdata/internetdata 3.6.0: block on isPlace and place ([`8e17796`](https://github.com/internetdata/sdk-nodejs-nextjs/commit/8e17796642bee96b3fe16fe9991a6dc998cb1d78))

## 2.0.7 - 2026-12-15

### Fixes

- Require @internetdata/internetdata 3.5.1: an empty error message falls back to the API's rc ([`24aa7ce`](https://github.com/internetdata/sdk-nodejs-nextjs/commit/24aa7ce60e933791f938efe0eee3444fba89105f))
- README: a paid plan, at the volume you need, with no plan named ([`35dbe4e`](https://github.com/internetdata/sdk-nodejs-nextjs/commit/35dbe4e186f5cab694bd5aedd030f61d426a7188))
- Test corpus: two more crawler terms ([`f18857e`](https://github.com/internetdata/sdk-nodejs-nextjs/commit/f18857e87b478221d790b15679ac2eaf207221fd))
- Test corpus: five more crawler terms ([`bbf1f7d`](https://github.com/internetdata/sdk-nodejs-nextjs/commit/bbf1f7dec638b9c4aa9995cd17d99947b5df4713))
- README: a header selector believes that header on every connection ([`b247f4d`](https://github.com/internetdata/sdk-nodejs-nextjs/commit/b247f4dc6a0887e12d3087b5b78b458ef4a336a3))
- Test corpus: seven more crawler terms ([`31f4ca6`](https://github.com/internetdata/sdk-nodejs-nextjs/commit/31f4ca6079b64062dc59c5174d56d0807f87247e))

## 2.0.6 - 2026-12-11

### Features

- Warn at build of an option it does not read, on @internetdata/internetdata 3.5.0 ([`cb0c6d3`](https://github.com/internetdata/sdk-nodejs-nextjs/commit/cb0c6d38edccb55226de3a51657c5e2ec8e1e26b))

## 2.0.5 - 2026-12-08

### Fixes

- Require @internetdata/internetdata 3.4.1: allowBots sends the User-Agent of 36 more named crawlers ([`a97cdae`](https://github.com/internetdata/sdk-nodejs-nextjs/commit/a97cdaee9513e78e8a4cae7e0767d48b895c61ba))

## 2.0.4 - 2026-12-07

### Features

- Require @internetdata/internetdata 3.4.0: a spent quota's 429 is logged once a minute ([`7669c48`](https://github.com/internetdata/sdk-nodejs-nextjs/commit/7669c48cc68c23e9084299861dc293c0d575e381))

## 2.0.3 - 2026-12-05

### Features

- Require @internetdata/internetdata 3.3.0: isIspproxy and ispproxy ([`7b4a056`](https://github.com/internetdata/sdk-nodejs-nextjs/commit/7b4a056c5d0e2aba8686dbd62804f3e7096bfa06))

### Fixes

- Docs: a free key answers the basics on its quota ([`bb15df8`](https://github.com/internetdata/sdk-nodejs-nextjs/commit/bb15df86972c66a376856ce97b81daaeb5b7f15f))

## 2.0.2 - 2026-12-03

### Features

- Require @internetdata/internetdata 3.2.0: reverse_ip, reverse_asn, reverse_ns, reverse_mx and a domain's company ([`70a0bcf`](https://github.com/internetdata/sdk-nodejs-nextjs/commit/70a0bcf330e559b89be0f1741e9fe779180d4705))

## 2.0.1 - 2026-11-29

### Fixes

- Require @internetdata/internetdata 3.1.0: a capped lookup's error is a CappedAnswerError ([`3ce7257`](https://github.com/internetdata/sdk-nodejs-nextjs/commit/3ce7257d857a2c941c57fb750dfbe88119558edf))

## 2.0.0 - 2026-11-29

### Breaking changes

- Require @internetdata/internetdata 3.0.0: a capped lookup fails open and is logged, absent members read absent ([`cdc1a3d`](https://github.com/internetdata/sdk-nodejs-nextjs/commit/cdc1a3d1d81cffe3dd8e13ba9fe687735318e509))

## 1.1.3 - 2026-11-29

### Features

- Require @internetdata/internetdata 2.21.0: a lookup answer without company or abuse is read, each reading empty ([`4759672`](https://github.com/internetdata/sdk-nodejs-nextjs/commit/4759672451c8e0572e8a673955c27e3144219837))

## 1.1.2 - 2026-11-28

### Features

- Require @internetdata/internetdata 2.20.0: allowBots sends only a crawler's User-Agent, at most four an address ([`e078d84`](https://github.com/internetdata/sdk-nodejs-nextjs/commit/e078d84670cf139de1b87c9112e2c31606f67f1e))

## 1.1.1 - 2026-11-26

### Features

- Require @internetdata/internetdata 2.19.0: a keyless answer without the bot, carrier, satellite and service flags ([`da66652`](https://github.com/internetdata/sdk-nodejs-nextjs/commit/da66652900e0d0d1f35a5779feb7446b895acde2))

## 1.1.0 - 2026-11-25

### Features

- Let a verified crawler through with allowBots ([`8787633`](https://github.com/internetdata/sdk-nodejs-nextjs/commit/8787633f7bc6f13c85aa4e313eb20f8060d21cf7))
- Require @internetdata/internetdata 2.18.0: a user agent sent with a lookup, and allowBots in the middleware core ([`9fddb58`](https://github.com/internetdata/sdk-nodejs-nextjs/commit/9fddb587c4f4c2efba92e530b9b6524ee632a39b))

## 1.0.11 - 2026-11-24

### Features

- Require @internetdata/internetdata 2.17.0: a condition on a list member matches any element ([`8f52df1`](https://github.com/internetdata/sdk-nodejs-nextjs/commit/8f52df153d17b05df3fa2099dc0f9634921ee92a))

## 1.0.10 - 2026-11-23

### Fixes

- Require internetdata 2.16.1 ([`54bf8d0`](https://github.com/internetdata/sdk-nodejs-nextjs/commit/54bf8d0fb22c5c1b2c7d529085802309920a6298))

## 1.0.9 - 2026-11-22

### Features

- Require internetdata 2.16.0: block on isBot, and read a paid answer's bot ([`9dd3624`](https://github.com/internetdata/sdk-nodejs-nextjs/commit/9dd3624f1a71e7073713761b088f8c696dae0900))
- README: block crawlers, monitors and scanners with isBot, on every plan ([`78f4fc9`](https://github.com/internetdata/sdk-nodejs-nextjs/commit/78f4fc901b714cf6d563107505b466da899ef475))

## 1.0.8 - 2026-11-20

### Fixes

- Require internetdata 2.15.0: a paid domain answer's hosting, home page and linking domains ([`cf6b842`](https://github.com/internetdata/sdk-nodejs-nextjs/commit/cf6b84278a519968ccb8e823ef69b887e497abac))

## 1.0.7 - 2026-11-20

### Fixes

- Require internetdata 2.14.2: the spec re-pinned to 2026.11.20 ([`5d8e441`](https://github.com/internetdata/sdk-nodejs-nextjs/commit/5d8e4418510c981f5ab91bad973f2cef178347a7))

## 1.0.6 - 2026-11-19

### Fixes

- Require internetdata 2.14.1: a reduced answer is cached a minute at most ([`2e8d3ef`](https://github.com/internetdata/sdk-nodejs-nextjs/commit/2e8d3ef1664b6e7f3230041f8e6b81e75f08f419))

## 1.0.5 - 2026-11-18

### Fixes

- Require internetdata 2.14.0: every request names the SDK ([`6ab6829`](https://github.com/internetdata/sdk-nodejs-nextjs/commit/6ab68295a36bb4ce0a7b9b71ce5b1004ce009e5a))

## 1.0.4 - 2026-11-17

### Features

- Require internetdata 2.13.0: cap_reached on a paid answer past its overage cap ([`0823a3a`](https://github.com/internetdata/sdk-nodejs-nextjs/commit/0823a3ae71485c2b1d5f48670c2afe6285717e99))

## 1.0.3 - 2026-11-16

### Features

- Require internetdata 2.12.0: an AS's rank, neighbors and hosted domains ([`b8d5ffa`](https://github.com/internetdata/sdk-nodejs-nextjs/commit/b8d5ffa5835cd3a4dd361c7fbcfbfd8a2d6d147e))

## 1.0.2 - 2026-11-15

### Features

- Require internetdata 2.11.0: hosted_domains lists its 10 most popular domains ([`5d2c171`](https://github.com/internetdata/sdk-nodejs-nextjs/commit/5d2c17162494bcb49dd7333534e257fa41c67e3e))

## 1.0.1 - 2026-11-14

### Fixes

- Require @internetdata/internetdata 2.10.1: a 403 can mean the key lacks the ip.lookup scope ([`df4904b`](https://github.com/internetdata/sdk-nodejs-nextjs/commit/df4904b4155affb5d2fd474bb0488df1987679a1))

## 1.0.0 - 2026-11-14

### Features

- Forward the visitor's InternetData record to your app with `createProxy`, read back with `readLookup`: the location, the network and the company behind the address, and the anonymity and hosting flags your plan serves ([`92969ab`](https://github.com/internetdata/sdk-nodejs-nextjs/commit/92969ab518f3f26315908ffd3099920aad781b54))
- Refuse a request with a `blockCondition` written in the shape of a result, by country, network type, anonymity or any other member, with 403 or an `onBlocked` of your own, or decide in your own proxy with `createGuard` ([`92969ab`](https://github.com/internetdata/sdk-nodejs-nextjs/commit/92969ab518f3f26315908ffd3099920aad781b54))
- Choose where the client address comes from: the left-most `X-Forwarded-For` entry by default, `xffIpSelector`, `headerIpSelector` for a header your edge writes, or a function of your own ([`92969ab`](https://github.com/internetdata/sdk-nodejs-nextjs/commit/92969ab518f3f26315908ffd3099920aad781b54))
- Fail open on any lookup failure unless `failClosed` is set, with a 2500 ms bound, no retry and a cache per proxy by default, and build for the Edge runtime as well as Node.js ([`92969ab`](https://github.com/internetdata/sdk-nodejs-nextjs/commit/92969ab518f3f26315908ffd3099920aad781b54))
